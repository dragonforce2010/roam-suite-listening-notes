// One player interface over <audio> and a YouTube iframe (postMessage API, no external script).
export interface Player {
  readonly element: HTMLElement;
  play(): void; pause(): void; seek(t: number): void; setRate(r: number): void;
  setVolume(v: number): void; volume(): number; setMuted(m: boolean): void; muted(): boolean;
  time(): number; duration(): number; playing(): boolean; /** It played to its end. */ ended(): boolean; ready(): boolean;
  /** What went wrong, or an empty string. */
  error(): '' | 'load' | 'embed';
  /** The player leaves the page: stop, and continue from here when it comes back. */
  suspend(): void;
  onChange(fn: () => void): () => void; destroy(): void;
}

abstract class Base {
  protected listeners = new Set<() => void>();
  onChange(fn: () => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  protected emit() { for (const fn of this.listeners) fn(); }
}

export class AudioPlayer extends Base implements Player {
  readonly element: HTMLAudioElement;
  /** A position asked for before the audio could be moved there. */
  private wanted: number | null = null;
  constructor(src: string) {
    super();
    const a = document.createElement('audio'); a.preload = 'metadata'; a.src = src;
    for (const ev of ['timeupdate', 'play', 'pause', 'loadedmetadata', 'ended', 'ratechange', 'volumechange', 'error']) a.addEventListener(ev, () => this.emit());
    // Some servers only let the browser seek once data has arrived, so try again when it can play.
    for (const ev of ['loadedmetadata', 'canplay']) a.addEventListener(ev, () => {
      if (this.wanted === null) return;
      if (Math.abs(a.currentTime - this.wanted) > 0.3) a.currentTime = this.wanted;
      if (ev === 'canplay' || Math.abs(a.currentTime - this.wanted) <= 0.3) this.wanted = null;
    });
    this.element = a;
  }
  play() { void this.element.play().catch(() => this.emit()); }
  pause() { this.element.pause(); }
  seek(t: number) { this.wanted = this.element.readyState < 3 ? Math.max(0, t) : null; this.element.currentTime = Math.max(0, Math.min(t, this.duration() || t)); this.emit(); }
  setRate(r: number) { this.element.defaultPlaybackRate = this.element.playbackRate = r; }
  setVolume(v: number) { this.element.volume = Math.max(0, Math.min(1, v)); this.emit(); }
  volume() { return this.element.volume; }
  setMuted(m: boolean) { this.element.muted = m; this.emit(); }
  muted() { return this.element.muted; }
  time() { return this.wanted ?? (this.element.currentTime || 0); }
  duration() { return Number.isFinite(this.element.duration) ? this.element.duration : 0; }
  playing() { return !this.element.paused && !this.element.ended; }
  ended() { return this.element.ended; }
  ready() { return this.element.readyState >= 1; }
  error() { return this.element.error ? 'load' as const : '' as const; }
  suspend() { this.pause(); }
  destroy() { this.element.pause(); this.element.removeAttribute('src'); this.element.load(); this.listeners.clear(); }
}

export class YouTubePlayer extends Base implements Player {
  readonly element: HTMLIFrameElement;
  private state = { time: 0, at: performance.now(), duration: 0, playing: false, ended: false, ready: false, rate: 1, volume: 100, muted: false, error: '' as '' | 'load' | 'embed' };
  /** Asked for before YouTube was ready (or while the player was off the page); done as soon as it is. */
  private wanted: { seek: number | null; play: boolean } = { seek: null, play: false };
  private hello = 0;
  private onMessage = (e: MessageEvent) => {
    if (e.source !== this.element.contentWindow) return;
    let data: any; try { data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
    if (data?.event === 'onReady') this.becomeReady();
    // 100: removed or private; 101 and 150: the owner does not allow other sites to play it.
    if (data?.event === 'onError') { this.state.error = [101, 150].includes(Number(data.info)) ? 'embed' : 'load'; this.state.playing = false; this.emit(); }
    const info = data?.info;
    if (data?.event === 'infoDelivery' && info) {
      this.becomeReady();
      if (typeof info.currentTime === 'number' && this.wanted.seek === null) { this.state.time = info.currentTime; this.state.at = performance.now(); }
      if (typeof info.duration === 'number' && info.duration > 0) this.state.duration = info.duration;
      if (typeof info.playerState === 'number') { this.state.playing = info.playerState === 1; this.state.ended = info.playerState === 0; }
      if (typeof info.playbackRate === 'number') this.state.rate = info.playbackRate;
      if (typeof info.volume === 'number') this.state.volume = info.volume;
      if (typeof info.muted === 'boolean') this.state.muted = info.muted;
      this.emit();
    }
  };
  private becomeReady() {
    clearInterval(this.hello);
    if (this.state.ready) return;
    this.state.ready = true;
    if (this.state.rate !== 1) this.command('setPlaybackRate', [this.state.rate]);
    if (this.wanted.play) this.play();
    this.emit();
  }
  constructor(videoId: string, start = 0) {
    super();
    const f = document.createElement('iframe');
    // The dock has its own transport; YouTube's controls would show a second progress bar (seen in Roam).
    f.src = `https://www.youtube.com/embed/${videoId}?enablejsapi=1&playsinline=1&rel=0&modestbranding=1&controls=0&disablekb=1&iv_load_policy=3&fs=0${start ? `&start=${Math.floor(start)}` : ''}&origin=${encodeURIComponent(location.origin)}`;
    f.allow = 'autoplay; encrypted-media; picture-in-picture'; f.title = 'YouTube'; f.setAttribute('allowfullscreen', '');
    // Every time the iframe (re)loads: say hello until the player answers.
    f.addEventListener('load', () => {
      const say = () => this.post({ event: 'listening', id: 1, channel: 'widget' });
      clearInterval(this.hello); let left = 40;
      this.hello = window.setInterval(() => { if (left-- > 0) say(); else clearInterval(this.hello); }, 250); say();
    });
    window.addEventListener('message', this.onMessage);
    this.element = f;
  }
  private post(msg: unknown) { this.element.contentWindow?.postMessage(JSON.stringify(msg), 'https://www.youtube.com'); }
  private command(func: string, args: unknown[] = []) { this.post({ event: 'command', func, args, id: 1, channel: 'widget' }); }
  play() {
    if (!this.state.ready) { this.wanted.play = true; this.emit(); return; }
    // Seeking a video that has not started would start it, so the position waits for Play.
    const { seek } = this.wanted; this.wanted = { seek: null, play: false };
    if (seek !== null) this.command('seekTo', [seek, true]);
    this.command('playVideo'); this.state.at = performance.now(); this.state.playing = true; this.state.ended = false; this.emit();
  }
  suspend() { const at = this.time(); if (this.state.ready) this.command('pauseVideo'); clearInterval(this.hello); Object.assign(this.state, { time: at, at: performance.now(), playing: false, ready: false }); this.wanted = { seek: at, play: false }; this.emit(); }
  error() { return this.state.error; }
  pause() { this.wanted.play = false; this.command('pauseVideo'); this.state.time = this.time(); this.state.at = performance.now(); this.state.playing = false; this.emit(); }
  seek(t: number) { if (this.state.ready && this.wanted.seek === null) this.command('seekTo', [Math.max(0, t), true]); else this.wanted.seek = Math.max(0, t); this.state.time = Math.max(0, t); this.state.at = performance.now(); this.state.ended = false; this.emit(); }
  setRate(r: number) { this.state.rate = r; this.command('setPlaybackRate', [r]); }
  setVolume(v: number) { this.state.volume = Math.round(Math.max(0, Math.min(1, v)) * 100); this.command('setVolume', [this.state.volume]); this.emit(); }
  volume() { return this.state.volume / 100; }
  setMuted(m: boolean) { this.state.muted = m; this.command(m ? 'mute' : 'unMute'); this.emit(); }
  muted() { return this.state.muted; }
  /** Interpolated between YouTube's ~4 Hz updates so timestamps are precise to ~0.1 s. */
  time() {
    const t = this.state.playing ? this.state.time + (performance.now() - this.state.at) / 1000 * this.state.rate : this.state.time;
    // (seen in Roam) interpolation ran past the end, stamping 00:19.021 on a 19 s video.
    return this.state.duration ? Math.min(t, this.state.duration) : t;
  }
  duration() { return this.state.duration; }
  playing() { return this.state.playing; }
  ended() { return this.state.ended; }
  ready() { return this.state.ready; }
  destroy() { clearInterval(this.hello); window.removeEventListener('message', this.onMessage); this.element.src = 'about:blank'; this.listeners.clear(); }
}
