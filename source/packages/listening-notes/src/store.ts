// Shared listening state: source and player, A/B marks and loop, transcript, chapters,
// clip review queue, recent sources and the system media keys.
import type { Ctx } from '../../core/src/v2/runtime.tsx';
import type { Cue } from '../../audio/src/model.ts';
import { parseSubtitles } from '../../audio/src/subtitles.ts';
import { AudioPlayer, YouTubePlayer } from './player.ts';
import type { Player } from './player.ts';
import { applePodcastId, clipMarkup, clipsOf, pageTitleFor, parseChapters, parseTranscriptJson, readSourceAttributes, sourceAttributes, youtubeId, youtubeStart } from './model.ts';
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

  const pageUid = (title: string) => api.pull('[:block/uid]', [':node/title', title])?.[':block/uid'] as string | undefined;

  async function ensureSourcePage(s: Source): Promise<string> {
    const title = pageTitleFor(s.title);
    if (pageUid(title)) return title;
    const uid = api.util.generateUID();
    await api.data.page.create({ page: { title, uid } });
    for (const [i, line] of sourceAttributes(s).entries()) await api.data.block.create({ location: { 'parent-uid': uid, order: i }, block: { string: line } });
    return title;
  }

  function attach(player: Player, source: Source) {
    offPlayer(); state.player?.destroy();
    if (localUrl && source.kind !== 'local') { URL.revokeObjectURL(localUrl); localUrl = null; }
    offPlayer = player.onChange(emit);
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
    async loadUrl(url: string, title: string) {
      set({ busy: true, error: '' });
      try {
        const id = youtubeId(url);
        if (id) {
          let name = title;
          if (!name) { try { const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`); if (r.ok) name = (await r.json()).title; } catch { /* offline or blocked */ } }
          const source: Source = { kind: 'youtube', url: `https://www.youtube.com/watch?v=${id}`, title: name || `YouTube ${id}`, videoId: id };
          source.page = await ensureSourcePage(source);
          attach(new YouTubePlayer(id, youtubeStart(url)), source);
          return source;
        }
        const name = title || decodeURIComponent(new URL(url).pathname.split('/').pop() || 'Recording').replace(/\.[a-z0-9]+$/i, '');
        const source: Source = { kind: 'audio', url, title: name };
        source.page = await ensureSourcePage(source);
        attach(new AudioPlayer(url), source);
        return source;
      } finally { set({ busy: false }); }
    },
    /** A podcast episode, with its chapters and transcript when the feed provides them. */
    async loadEpisode(ep: Episode) {
      await store.loadUrl(ep.url, ep.title);
      if (ep.transcript) void fetch(ep.transcript.url).then(async r => { if (!r.ok) return; const cues = ep.transcript!.type.includes('json') ? parseTranscriptJson(await r.json()).map((c, i) => ({ ...c, line: i + 1 })) : parseSubtitles(await r.text()).cues; if (cues.length) set({ cues }); }).catch(() => {});
      if (ep.chapters) void fetch(ep.chapters).then(async r => { if (r.ok) set({ chapters: parseChapters(await r.json()) }); }).catch(() => {});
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
      if (localUrl) URL.revokeObjectURL(localUrl);
      localUrl = URL.createObjectURL(file);
      const source: Source = { kind: 'local', url: `local:${file.name}`, title: file.name.replace(/\.[a-z0-9]+$/i, '') };
      source.page = await ensureSourcePage(source);
      attach(new AudioPlayer(localUrl), source);
      return source;
    },
    /** Loads the source a clip points to; local files must be chosen again (never uploaded). */
    async loadPage(title: string): Promise<boolean> {
      if (state.source?.page === title) return true;
      const uid = pageUid(title); if (!uid) { set({ error: ctx.t(`找不到来源页面 [[${title}]]。`, `Source page [[${title}]] not found.`) }); return false; }
      const lines: string[] = (api.pull('[{:block/children [:block/string]}]', [':block/uid', uid])?.[':block/children'] ?? []).map((c: any) => c[':block/string'] ?? '');
      const { url, kind } = readSourceAttributes(lines);
      if (!url || kind === 'local') { set({ error: kind === 'local' ? ctx.t(`请重新选择本地文件“${title}”。本地音频从不上传。`, `Choose the local file “${title}” again. Local audio is never uploaded.`) : ctx.t(`[[${title}]] 没有 source-url:: 属性。`, `[[${title}]] has no source-url:: attribute.`) }); return false; }
      await store.loadUrl(url, title);
      return true;
    },
    unload() { offPlayer(); state.player?.destroy(); unbindMediaKeys(); set({ player: null, source: null, a: null, b: null, cues: [], chapters: [], rangeEnd: null, loop: false, queue: null, error: '' }); },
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
      const rows: [string, string][] = api.q(`[:find ?u ?s :where [?p :node/title "${page.replace(/"/g, '\\"')}"] [?b :block/refs ?p] [?b :block/uid ?u] [?b :block/string ?s]]`);
      return clipsOf(rows, page);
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
