// Shared listening state: current source and player, A/B marks, transcript, range playback.
import type { Ctx } from '../../core/src/v2/runtime.tsx';
import type { Cue } from '../../audio/src/model.ts';
import { AudioPlayer, YouTubePlayer } from './player.ts';
import type { Player } from './player.ts';
import { clipMarkup, pageTitleFor, readSourceAttributes, sourceAttributes, youtubeId, youtubeStart } from './model.ts';
import type { Source } from './model.ts';

export interface State { source: Source | null; player: Player | null; a: number | null; b: number | null; cues: Cue[]; rangeEnd: number | null; error: string }

export function createStore(ctx: Ctx) {
  const api = ctx.api;
  let state: State = { source: null, player: null, a: null, b: null, cues: [], rangeEnd: null, error: '' };
  const listeners = new Set<() => void>();
  const emit = () => { for (const fn of listeners) fn(); };
  const set = (patch: Partial<State>) => { state = { ...state, ...patch }; emit(); };
  let localUrl: string | null = null;
  let offPlayer = () => {};
  // Range playback stops at B; a short timer is enough for note-taking precision.
  const rangeTimer = window.setInterval(() => {
    const p = state.player; if (!p || state.rangeEnd === null) return;
    if (p.time() >= state.rangeEnd - 0.05) { p.pause(); set({ rangeEnd: null }); }
  }, 100);
  ctx.dispose(() => { clearInterval(rangeTimer); state.player?.destroy(); if (localUrl) URL.revokeObjectURL(localUrl); });

  const pageUid = (title: string) => api.pull('[:block/uid]', [':node/title', title])?.[':block/uid'] as string | undefined;

  async function ensureSourcePage(s: Source): Promise<string> {
    const title = pageTitleFor(s.title);
    const existing = pageUid(title);
    if (existing) return title;
    const uid = api.util.generateUID();
    await api.data.page.create({ page: { title, uid } });
    for (const [i, line] of sourceAttributes(s).entries()) await api.data.block.create({ location: { 'parent-uid': uid, order: i }, block: { string: line } });
    return title;
  }

  function attach(player: Player, source: Source) {
    offPlayer(); state.player?.destroy();
    if (localUrl && source.kind !== 'local') { URL.revokeObjectURL(localUrl); localUrl = null; }
    offPlayer = player.onChange(emit);
    set({ player, source, a: null, b: null, rangeEnd: null, error: '' });
  }

  return {
    get: () => state,
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    async loadUrl(url: string, title: string) {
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
      await this.loadUrl(url, title);
      return true;
    },
    unload() { offPlayer(); state.player?.destroy(); set({ player: null, source: null, a: null, b: null, cues: [], rangeEnd: null, error: '' }); },
    play() { state.player?.play(); },
    toggle() { const p = state.player; if (!p) return; set({ rangeEnd: null }); p.playing() ? p.pause() : p.play(); },
    seekBy(d: number) { const p = state.player; if (p) p.seek(p.time() + d); },
    seek(t: number) { state.player?.seek(t); },
    rate(r: number) { state.player?.setRate(r); },
    playRange(start: number, end?: number) { const p = state.player; if (!p) return; p.seek(start); set({ rangeEnd: end ?? null }); p.play(); },
    markA() { const p = state.player; if (p) set({ a: p.time(), b: state.b !== null && state.b <= p.time() ? null : state.b }); },
    markB() { const p = state.player; if (p && (state.a === null || p.time() > state.a)) set({ b: p.time() }); },
    timestamp(): string | null { const s = state.source, p = state.player; return s?.page && p ? clipMarkup(s.page, p.time()) : null; },
    clip(): string | null { const s = state.source; if (!s?.page || state.a === null) return null; return clipMarkup(s.page, state.a, state.b ?? undefined); },
    setCues(cues: Cue[]) { set({ cues }); },
    setError(error: string) { set({ error }); },
  };
}
export type Store = ReturnType<typeof createStore>;
