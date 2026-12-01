import React from 'react';
import { defineExtension } from '../../core/src/v2/runtime.tsx';
import type { InlineProps } from '../../core/src/v2/runtime.tsx';
import { createStore } from './store.ts';
import { insertOrAppend, ListeningDock } from './ListeningDock.tsx';
import { clipTime, parseClip, pillTime, SHORTCUTS } from './model.ts';

const css = `
.rln{font-size:13px}
.rln-load{display:flex;flex-direction:column;gap:8px;padding-top:6px}
.rln-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:6px 0}
.rln-source{display:flex;align-items:center;gap:6px;margin:4px 0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.rln-source a{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}
.rln-media.rln-youtube iframe{width:100%;aspect-ratio:16/9;border:0;border-radius:6px;background:#000}
.rln-seek{width:100%;margin:6px 0 2px}
.rln-time{font-variant-numeric:tabular-nums;margin:0 6px;opacity:.8}
.rln-transport{justify-content:center}
.rln-hint{font-size:12px;margin:6px 0 0}
.rln-episodes{max-height:200px;overflow:auto;border:1px solid rgba(16,22,26,.12);border-radius:6px}
.rln-cues{max-height:100%;overflow:auto}
.rln-cue{display:flex;gap:8px;align-items:flex-start;padding:4px 6px;border-radius:4px;cursor:pointer}
.rln-cue:hover{background:rgba(138,155,168,.15)}.rln-active{background:rgba(43,149,214,.15)}
.rln-cue-time{font-variant-numeric:tabular-nums;opacity:.6;flex:0 0 auto}.rln-cue-text{flex:1}
.rln-pill{display:inline-flex;align-items:center;gap:4px;padding:0 8px;height:20px;border-radius:10px;border:1px solid rgba(43,149,214,.5);background:rgba(43,149,214,.1);color:inherit;font-size:12px;cursor:pointer;vertical-align:middle;font-variant-numeric:tabular-nums}
.rln-pill:hover{background:rgba(43,149,214,.22)}
.rln-pill-bad{border-color:rgba(219,55,55,.5);background:rgba(219,55,55,.08)}
`;

export default defineExtension({
  id: 'roam-listening-notes', prefix: 'rln', title: ['Roam Suite：听写笔记', 'Roam Suite: Listening Notes'], css,
  setup(ctx) {
    const store = createStore(ctx);
    const dock = ctx.dock('player', () => ctx.t('听写笔记', 'Listening Notes'), () => <ListeningDock ctx={ctx} store={store} />);
    const ensure = () => { if (!dock.isOpen()) dock.open(); };

    // Inline clip pill: {{audio-clip: [[Source]] 01:02–01:15}}
    function ClipPill({ args }: InlineProps) {
      const clip = parseClip(args);
      if (!clip) return <span className="rln-pill rln-pill-bad" title={ctx.t('无法识别的片段格式', 'Unrecognised clip')}>♪ {args.join(' ')}</span>;
      const label = `${pillTime(clip.start)}${clip.end !== undefined ? `–${pillTime(clip.end)}` : ''}`;
      const exact = `${clipTime(clip.start)}${clip.end !== undefined ? `–${clipTime(clip.end)}` : ''}`;
      return (
        <button type="button" className="rln-pill dont-unfocus-block" title={ctx.t(`${clip.source} · ${exact} · 点击播放，Shift+点击打开来源`, `${clip.source} · ${exact} · click to play, Shift+click opens the source`)}
          onMouseDown={e => { e.preventDefault(); e.stopPropagation(); }}
          onClick={async e => {
            e.stopPropagation();
            if (e.shiftKey) { const uid = ctx.api.pull('[:block/uid]', [':node/title', clip.source])?.[':block/uid']; if (uid) void ctx.navigate(uid, true); return; }
            ensure();
            if (await store.loadPage(clip.source)) window.setTimeout(() => store.playRange(clip.start, clip.end), store.get().player?.ready() ? 0 : 1200);
          }}>▶ {label}</button>
      );
    }
    ctx.inline('audio-clip', ClipPill, { inline: true });

    const actions: Record<string, () => void> = {
      toggle: () => store.toggle(), back: () => store.seekBy(-5), forward: () => store.seekBy(5),
      timestamp: () => void insertOrAppend(ctx, store, store.timestamp()),
      markA: () => store.markA(), markB: () => store.markB(), clip: () => void insertOrAppend(ctx, store, store.clip()),
    };
    ctx.palette('打开播放器', 'Open player', () => ensure());
    ctx.palette('播放/暂停（⌥⇧K）', 'Play / pause (⌥⇧K)', actions.toggle);
    ctx.palette('插入当前时间点（⌥⇧T）', 'Insert current timestamp (⌥⇧T)', actions.timestamp);
    ctx.palette('插入 A–B 片段（⌥⇧C）', 'Insert A–B clip (⌥⇧C)', actions.clip);
    ctx.slash('插入时间点', 'Insert audio timestamp', () => store.timestamp() ?? '');
    ctx.topbar('headset', '听写笔记', 'Listening Notes', () => (dock.isOpen() ? dock.close() : dock.open()));

    // Alt+Shift shortcuts work while typing in a block, which is the point: take notes, keep listening.
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || !e.shiftKey || e.metaKey || e.ctrlKey) return;
      const action = SHORTCUTS[e.code as keyof typeof SHORTCUTS];
      if (!action || !store.get().player) return;
      e.preventDefault(); e.stopPropagation(); actions[action]();
    };
    window.addEventListener('keydown', onKey, true);
    ctx.dispose(() => window.removeEventListener('keydown', onKey, true));
    (window as any).roamSuiteListening = { store, open: ensure };
    ctx.dispose(() => { delete (window as any).roamSuiteListening; });
  },
});
