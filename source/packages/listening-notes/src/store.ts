// Shared listening state: source and player, A/B marks and loop, transcript, chapters,
// clip review queue, recent sources and the system media keys.
import type { Ctx } from '../../core/src/v2/runtime.tsx';
import type { Cue } from '../../audio/src/model.ts';
import { parseSubtitles } from '../../audio/src/subtitles.ts';
import { AudioPlayer, YouTubePlayer } from './player.ts';
import type { Player } from './player.ts';
import { applePodcastId, clipMarkup, clipsOf, parseChapters, parseTranscriptJson, youtubeId, youtubeStart } from './model.ts';
import { ensureSourcePage, isPrivateUrl, readSourcePage } from './sources.ts';
import type { PrivateUrls } from './sources.ts';
import type { Chapter, ClipRef, Episode, Source } from './model.ts';

export interface Recent { title: string; url: string; kind: Source['kind'] }
export interface State {
  source: Source | null; player: Player | null; a: number | null; b: number | null; cues: Cue[]; chapters: Chapter[];
  rangeEnd: number | null; loop: boolean; queue: ClipRef[] | null; queueIndex: number; error: string; busy: boolean;
}

export function createStore(ctx: Ctx) {
  const api = ctx.api;
  let state: State = { source: null, player: null, a: null, b: null, cues: [], chapters: [], rangeEnd: null, loop: false, queue: null, queueIndex: 0, error: '', busy: false };
  const listeners = new Set<() => void>();
  const emit = () => { for (const fn of listeners) fn(); };
  const set = (patch: Partial<State>) => { state = { ...state, ...patch }; emit(); };
  let localUrl: string | null = null;
  let offPlayer = () => {};
  const skip = () => ctx.settings.get<number>('skip', 5);

  // Range playback stops at its end (or loops A–B, or moves to the next queued clip).
  const rangeTimer = window.setInterval(() => {
    const p = state.player; if (!p) return;
    if (state.loop && state.a !== null && state.b !== null && p.playing() && p.time() >= state.b - 0.04) { p.seek(state.a); return; }
    if (state.rangeEnd === null || p.time() < state.rangeEnd - 0.04) return;
    if (state.queue && state.queueIndex + 1 < state.queue.length) { playQueued(state.queueIndex + 1); return; }
    p.pause(); set({ rangeEnd: null, queue: null, queueIndex: 0 });
  }, 50);

  const media = (navigator as any).mediaSession;
  const bindMediaKeys = () => {
    if (!media) return;
    const handlers: Record<string, () => void> = {
      play: () => store.play(), pause: () => state.player?.pause(),
      seekbackward: () => store.seekBy(-skip()), seekforward: () => store.seekBy(skip()),
      previoustrack: () => store.seekBy(-skip()), nexttrack: () => store.seekBy(skip()),
    };
    for (const [k, fn] of Object.entries(handlers)) { try { media.setActionHandler(k, fn); } catch { /* unsupported action */ } }
    try { media.metadata = new (window as any).MediaMetadata({ title: state.source?.title ?? '', artist: 'Listening Notes' }); } catch { /* no MediaMetadata */ }
  };
  const unbindMediaKeys = () => { if (!media) return; for (const k of ['play', 'pause', 'seekbackward', 'seekforward', 'previoustrack', 'nexttrack']) { try { media.setActionHandler(k, null); } catch { /* ignore */ } } };
  ctx.dispose(() => { clearInterval(rangeTimer); state.player?.destroy(); unbindMediaKeys(); if (localUrl) URL.revokeObjectURL(localUrl); });

  // Addresses with a login or token never enter the graph; they are kept here, by source page.
  const secrets: PrivateUrls = {
    get: uid => ctx.settings.get<Record<string, string>>('private-sources', {})[uid],
    set: (uid, url) => ctx.settings.set('private-sources', { ...ctx.settings.get<Record<string, string>>('private-sources', {}), [uid]: url }),
  };
  /** Each load takes a number; when a newer one started, or the extension was unloaded, the older one stops. */
  let current = 0;
  const begin = () => { const mine = ++current; return () => mine === current && !ctx.signal.aborted; };
  async function openPage(source: Source): Promise<void> {
    source.page = await ensureSourcePage(api, source, secrets);
    if ((source.private || isPrivateUrl(source.url)) && !ctx.settings.get('private-told', false)) {
      await ctx.settings.set('private-told', true);
      ctx.toast(ctx.t('这个链接带有访问凭证，所以没有写进图谱，只保存在插件设置里。', 'This link contains an access token, so it is kept in the extension’s settings and not written to the graph.'), 'primary', undefined, 12000);
    }
  }

  function attach(player: Player, source: Source) {
    offPlayer(); state.player?.destroy();
    if (localUrl && source.kind !== 'local') { URL.revokeObjectURL(localUrl); localUrl = null; }
    offPlayer = player.onChange(() => {
      const problem = player.error();
      const error = problem === 'embed' ? ctx.t('这个视频不允许在其他网站播放。', 'The owner of this video does not allow playing it on other sites.')
        : problem ? ctx.t('没能载入这个音频或视频。请检查链接能否在浏览器里直接打开。', 'This recording could not be loaded. Check that the link opens in your browser.') : '';
      if (error && state.error !== error) set({ error }); else emit();
    });
    set({ player, source, a: null, b: null, rangeEnd: null, loop: false, queue: null, queueIndex: 0, cues: [], chapters: [], error: '' });
    bindMediaKeys();
    if (source.kind !== 'local') void ctx.settings.set('recent', [{ title: source.page ?? source.title, url: source.url, kind: source.kind }, ...ctx.settings.get<Recent[]>('recent', []).filter(r => r.url !== source.url)].slice(0, 6));
  }

  function playQueued(i: number) {
    const q = state.queue; const p = state.player; if (!q || !p) return;
    const c = q[i]; p.seek(c.start); set({ queueIndex: i, rangeEnd: c.end ?? c.start + 8 }); p.play();
  }

  const store = {
    get: () => state,
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    /** Null when a newer load, or unloading the extension, took over. */
    async loadUrl(url: string, title: string, hidden = false): Promise<Source | null> {
      const active = begin();
      set({ busy: true, error: '' });
      try {
        const id = youtubeId(url);
        if (id) {
          let name = title;
          if (!name) { try { const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`); if (r.ok) name = (await r.json()).title; } catch { /* offline or blocked */ } }
          const source: Source = { kind: 'youtube', url: `https://www.youtube.com/watch?v=${id}`, title: name || `YouTube ${id}`, videoId: id };
          if (!active()) return null;
          await openPage(source);
          if (!active()) return null;
          attach(new YouTubePlayer(id, youtubeStart(url)), source);
          return source;
        }
        const name = title || decodeURIComponent(new URL(url).pathname.split('/').pop() || 'Recording').replace(/\.[a-z0-9]+$/i, '');
        const source: Source = { kind: 'audio', url, title: name, private: hidden || undefined };
        await openPage(source);
        if (!active()) return null;
        attach(new AudioPlayer(url), source);
        return source;
      } finally { if (active()) set({ busy: false }); }
    },
    /** A podcast episode, with its chapters and transcript when the feed provides them. */
    async loadEpisode(ep: Episode) {
      const source = await store.loadUrl(ep.url, ep.title, ep.private);
      if (!source) return;
      const here = () => state.source === source;
      if (ep.transcript) void fetch(ep.transcript.url).then(async r => { if (!r.ok) return; const cues = ep.transcript!.type.includes('json') ? parseTranscriptJson(await r.json()).map((c, i) => ({ ...c, line: i + 1 })) : parseSubtitles(await r.text()).cues; if (cues.length && here()) set({ cues }); }).catch(() => {});
      if (ep.chapters) void fetch(ep.chapters).then(async r => { if (!r.ok) return; const chapters = parseChapters(await r.json()); if (here()) set({ chapters }); }).catch(() => {});
    },
    /** Apple Podcasts show link → its RSS feed, through Apple's public lookup API. */
    async resolveFeed(url: string): Promise<string> {
      const id = applePodcastId(url); if (!id) return url;
      const r = await fetch(`https://itunes.apple.com/lookup?id=${id}&entity=podcast`);
      const feed = r.ok ? (await r.json()).results?.[0]?.feedUrl : null;
      if (!feed) throw new Error(ctx.t('没能从 Apple Podcasts 找到这个节目的订阅源。', 'Could not find this show’s feed on Apple Podcasts.'));
      return feed;
    },
    async loadFile(file: File) {
      const active = begin();
      const source: Source = { kind: 'local', url: `local:${file.name}`, title: file.name.replace(/\.[a-z0-9]+$/i, '') };
      await openPage(source);
      if (!active()) return null;
      if (localUrl) URL.revokeObjectURL(localUrl);
      localUrl = URL.createObjectURL(file);
      attach(new AudioPlayer(localUrl), source);
      return source;
    },
    /** Loads the source a clip points to; local files must be chosen again (never uploaded). */
    async loadPage(title: string): Promise<boolean> {
      if (state.source?.page === title) return true;
      const saved = readSourcePage(api, title, secrets); if (!saved) { set({ error: ctx.t(`找不到来源页面 [[${title}]]。`, `Source page [[${title}]] not found.`) }); return false; }
      const { url, kind } = saved;
      if (!url || kind === 'local') { set({ error: kind === 'local' ? ctx.t(`请重新选择本地文件“${title}”。本地音频从不上传。`, `Choose the local file “${title}” again. Local audio is never uploaded.`) : ctx.t(`[[${title}]] 上没有可用的 source-url::（私密链接只保存在载入它的账号里）。`, `[[${title}]] has no usable source-url:: (private links are kept only for the account that loaded them).`) }); return false; }
      return !!(await store.loadUrl(url, title));
    },
    /** The dock closes: the iframe leaves the page, so stop and remember the position. */
    suspend() { state.player?.suspend(); set({ rangeEnd: null, queue: null }); },
    unload() { current++; offPlayer(); state.player?.destroy(); unbindMediaKeys(); set({ player: null, source: null, a: null, b: null, cues: [], chapters: [], rangeEnd: null, loop: false, queue: null, error: '', busy: false }); },
    play() { state.player?.play(); },
    toggle() { const p = state.player; if (!p) return; set({ rangeEnd: null, queue: null }); p.playing() ? p.pause() : p.play(); },
    seekBy(d: number) { const p = state.player; if (p) p.seek(p.time() + d); },
    seek(t: number) { state.player?.seek(t); },
    rate(r: number) { state.player?.setRate(r); },
    volumeBy(d: number) { const p = state.player; if (p) { p.setMuted(false); p.setVolume(p.volume() + d); } },
    toggleMute() { const p = state.player; if (p) p.setMuted(!p.muted()); },
    toggleLoop() { set({ loop: !state.loop && state.a !== null && state.b !== null }); },
    playRange(start: number, end?: number) { const p = state.player; if (!p) return; p.seek(start); set({ rangeEnd: end ?? null, queue: null }); p.play(); },
    markA() { const p = state.player; if (p) set({ a: p.time(), b: state.b !== null && state.b <= p.time() ? null : state.b }); },
    markB() { const p = state.player; if (p && (state.a === null || p.time() > state.a)) set({ b: p.time() }); },
    timestamp(): string | null { const s = state.source, p = state.player; return s?.page && p ? clipMarkup(s.page, p.time()) : null; },
    clip(): string | null { const s = state.source; if (!s?.page || state.a === null) return null; return clipMarkup(s.page, state.a, state.b ?? undefined); },
    /** Every clip of the current source, in time order. */
    clips(): ClipRef[] {
      const page = state.source?.page; if (!page) return [];
      const refs = api.pull('[{:block/_refs [:block/uid :block/string]}]', [':node/title', page])?.[':block/_refs'] ?? [];
      return clipsOf(refs.map((b: any): [string, string] => [b[':block/uid'], b[':block/string'] ?? '']), page);
    },
    /** Review: plays each clip in order (8 s for a point in time). */
    playAll(list: ClipRef[]) { if (!list.length || !state.player) return; set({ queue: list }); playQueued(0); },
    stopQueue() { state.player?.pause(); set({ queue: null, rangeEnd: null }); },
    setCues(cues: Cue[]) { set({ cues }); },
    setError(error: string) { set({ error }); },
  };
  return store;
}
export type Store = ReturnType<typeof createStore>;
