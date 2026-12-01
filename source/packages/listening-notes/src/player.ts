// One player interface over <audio> and a YouTube iframe (postMessage API, no external script).
export interface Player {
  readonly element: HTMLElement;
  play(): void; pause(): void; seek(t: number): void; setRate(r: number): void;
  time(): number; duration(): number; playing(): boolean; ready(): boolean;
  onChange(fn: () => void): () => void; destroy(): void;
}

abstract class Base {
  protected listeners = new Set<() => void>();
  onChange(fn: () => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  protected emit() { for (const fn of this.listeners) fn(); }
}

export class AudioPlayer extends Base implements Player {
  readonly element: HTMLAudioElement;
  constructor(src: string) {
    super();
    const a = document.createElement('audio'); a.preload = 'metadata'; a.src = src; a.crossOrigin = 'anonymous';
    for (const ev of ['timeupdate', 'play', 'pause', 'loadedmetadata', 'ended', 'ratechange', 'error']) a.addEventListener(ev, () => this.emit());
    this.element = a;
  }
  play() { void this.element.play().catch(() => this.emit()); }
  pause() { this.element.pause(); }
  seek(t: number) { this.element.currentTime = Math.max(0, Math.min(t, this.duration() || t)); this.emit(); }
  setRate(r: number) { this.element.playbackRate = r; }
  time() { return this.element.currentTime || 0; }
  duration() { return Number.isFinite(this.element.duration) ? this.element.duration : 0; }
  playing() { return !this.element.paused && !this.element.ended; }
  ready() { return this.element.readyState >= 1; }
  error() { return this.element.error ? this.element.error.message || 'This audio could not be loaded.' : ''; }
  destroy() { this.element.pause(); this.element.removeAttribute('src'); this.element.load(); this.listeners.clear(); }
}

export class YouTubePlayer extends Base implements Player {
  readonly element: HTMLIFrameElement;
  private state = { time: 0, at: performance.now(), duration: 0, playing: false, ready: false, rate: 1 };
  private onMessage = (e: MessageEvent) => {
    if (e.source !== this.element.contentWindow) return;
    let data: any; try { data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
    if (data?.event === 'onReady') { this.state.ready = true; this.emit(); }
    const info = data?.info;
    if (data?.event === 'infoDelivery' && info) {
      if (typeof info.currentTime === 'number') { this.state.time = info.currentTime; this.state.at = performance.now(); }
      if (typeof info.duration === 'number' && info.duration > 0) this.state.duration = info.duration;
      if (typeof info.playerState === 'number') this.state.playing = info.playerState === 1;
      if (typeof info.playbackRate === 'number') this.state.rate = info.playbackRate;
      this.state.ready = true; this.emit();
    }
  };
  constructor(videoId: string, start = 0) {
    super();
    const f = document.createElement('iframe');
    f.src = `https://www.youtube.com/embed/${videoId}?enablejsapi=1&playsinline=1&rel=0&modestbranding=1${start ? `&start=${Math.floor(start)}` : ''}&origin=${encodeURIComponent(location.origin)}`;
    f.allow = 'autoplay; encrypted-media; picture-in-picture'; f.title = 'YouTube'; f.setAttribute('allowfullscreen', '');
    f.addEventListener('load', () => { this.post({ event: 'listening', id: 1, channel: 'widget' }); });
    window.addEventListener('message', this.onMessage);
    this.element = f;
  }
  private post(msg: unknown) { this.element.contentWindow?.postMessage(JSON.stringify(msg), 'https://www.youtube.com'); }
  private command(func: string, args: unknown[] = []) { this.post({ event: 'command', func, args, id: 1, channel: 'widget' }); }
  play() { this.command('playVideo'); this.state.playing = true; this.emit(); }
  pause() { this.command('pauseVideo'); this.state.time = this.time(); this.state.at = performance.now(); this.state.playing = false; this.emit(); }
  seek(t: number) { this.command('seekTo', [Math.max(0, t), true]); this.state.time = Math.max(0, t); this.state.at = performance.now(); this.emit(); }
  setRate(r: number) { this.command('setPlaybackRate', [r]); }
  /** Interpolated between YouTube's ~4 Hz updates so timestamps are precise to ~0.1 s. */
  time() {
    const t = this.state.playing ? this.state.time + (performance.now() - this.state.at) / 1000 * this.state.rate : this.state.time;
    // (seen in Roam) interpolation ran past the end, stamping 00:19.021 on a 19 s video.
    return this.state.duration ? Math.min(t, this.state.duration) : t;
  }
  duration() { return this.state.duration; }
  playing() { return this.state.playing; }
  ready() { return this.state.ready; }
  destroy() { window.removeEventListener('message', this.onMessage); this.element.src = 'about:blank'; this.listeners.clear(); }
}
