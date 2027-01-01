import React from 'react';
import { Position, Tooltip } from '@blueprintjs/core';
import { defineExtension } from '../../core/src/v2/runtime.tsx';
import type { InlineProps } from '../../core/src/v2/runtime.tsx';
import { liveString } from '../../core/src/v2/writes.ts';
import { createStore } from './store.ts';
import { insertOrAppend, ListeningDock, MiniPlayer, watchCaret } from './ListeningDock.tsx';
import { clipIn, clipMarkup, clipTime, cuesBetween, mediaUrlIn, nativeTimestamp, parseClip, pillTime } from './model.ts';

const BPTooltip = Tooltip as unknown as React.ComponentType<any>;

const css = `
.rln{font-size:13px;color:var(--rs-fg)}
.rln-empty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:10px;padding:10px 4px 4px}
.rln-empty-icon{width:48px;height:48px;border-radius:15px;display:grid;place-items:center;background:var(--rs-accent-soft);color:var(--rs-accent)}
.rln-empty h4{margin:2px 0 0;font-size:15px;font-weight:700;color:var(--rs-fg)}
.rln-empty>p{margin:0;color:var(--rs-muted);line-height:1.5;max-width:320px}
.rln-empty .bp3-input-group{width:100%;margin-top:4px}
.rln-kinds{display:flex;flex-wrap:wrap;justify-content:center;gap:6px}
.rln-kinds span,.rln-file{font-size:11px;padding:2px 8px;border-radius:10px;background:var(--rs-hover);color:var(--rs-muted)!important}
.rln-file{border:1px dashed var(--rs-border-strong);background:transparent;cursor:pointer;display:inline-flex;gap:4px;align-items:center}.rln-file:hover{color:var(--rs-fg)!important;border-color:var(--rs-accent)}
.rln-recent{width:100%;text-align:left;margin-top:6px}
.rln-label{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--rs-muted);margin:0 0 4px 2px}
.rln-recent-row,.rln-episode{display:flex;align-items:center;gap:8px;width:100%;padding:7px 8px;border:0;border-radius:7px;background:transparent;color:var(--rs-fg)!important;font:inherit;text-align:left;cursor:pointer}
.rln-recent-row:hover,.rln-episode:hover{background:var(--rs-hover)}
.rln-recent-title,.rln-episode-title{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}
.rln-recent-row .bp3-icon,.rln-episode .bp3-icon{flex:0 0 auto}
.rln-recent-row .bp3-icon,.rln-episode .bp3-icon{color:var(--rs-muted)}
.rln-privacy{display:flex;gap:6px;align-items:center;font-size:11px!important;color:var(--rs-subtle)!important}
.rln-episodes-head{display:flex;align-items:center;justify-content:space-between;color:var(--rs-muted);font-size:12px;margin-bottom:4px}
.rln-episodes{max-height:340px;overflow:auto}
.rln-episode-extras{display:flex;gap:4px}.rln-episode-date{font-size:11px;color:var(--rs-muted)}
.rln-source{display:flex;align-items:center;gap:8px;margin:0 0 8px;min-width:0}
.rln-source a,.rln-source-new{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;color:var(--rs-fg)!important}
.rln-kind{width:22px;height:22px;border-radius:6px;display:grid;place-items:center;flex:0 0 22px;background:var(--rs-hover);color:var(--rs-muted)}
.rln-kind.is-youtube{background:rgba(255,0,0,.1);color:#e02424}
.rln-media.rln-youtube iframe{width:100%;aspect-ratio:16/9;border:0;border-radius:10px;background:#000;display:block}
.rln-media:not(.rln-youtube){display:none}
.rln-audio-card{display:flex;gap:10px;align-items:center;padding:12px;border-radius:10px;background:linear-gradient(135deg,var(--rs-accent-soft),var(--rs-surface-2));color:var(--rs-accent)}
.rln-audio-card div{display:flex;flex-direction:column;min-width:0}.rln-audio-card strong{color:var(--rs-fg);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rln-audio-card span{font-size:12px;color:var(--rs-muted)}
.rln-seekbar{position:relative;height:18px;margin:10px 0 2px}
.rln-track{position:absolute;left:0;right:0;top:7px;height:4px;border-radius:2px;background:var(--rs-border-strong);overflow:hidden}
.rln-fill{position:absolute;left:0;top:0;bottom:0;background:var(--rs-accent);border-radius:2px}
.rln-range{position:absolute;top:0;bottom:0;background:#f5c542;opacity:.85}.rln-range.is-loop{background:#16a37f}
.rln-tick{position:absolute;top:-1px;bottom:-1px;width:2px;background:var(--rs-surface);opacity:.9}
.rln-seekbar input{position:absolute;inset:0;width:100%;margin:0;opacity:0;cursor:pointer}
.rln-transport{display:flex;align-items:center;gap:8px}
.rln-time{min-width:44px;font-size:12px;color:var(--rs-muted);font-variant-numeric:tabular-nums}.rln-time.is-end{text-align:right}
.rln-transport-main{flex:1;display:flex;justify-content:center;align-items:center;gap:10px}
.rln-play.bp3-button{width:44px;height:44px;border-radius:50%;box-shadow:0 4px 14px color-mix(in srgb,var(--rs-accent) 35%,transparent)!important}
.rln-skip.bp3-button{display:inline-flex;gap:2px;align-items:center;font-size:11px;font-weight:600;color:var(--rs-muted)!important}
.rln-skip .bp3-icon{color:var(--rs-muted)!important}
.rln-tools{display:flex;align-items:center;gap:4px;margin:6px 0 10px}
.rln-tools-gap{flex:1}
.rln-chip.bp3-button{font-weight:600;font-size:12px;min-width:38px}
.rln-mark.bp3-button{font-weight:700;font-size:12px}.rln-mark span{font-weight:400;color:var(--rs-muted);margin-left:4px;font-variant-numeric:tabular-nums}
.rln-actions{display:flex;gap:8px;margin-bottom:6px}
.rln-actions .bp3-button{flex:1;justify-content:center;white-space:nowrap;min-width:0}
.rln-actions .bp3-button-text{display:inline-flex;align-items:center;gap:6px}
.rln-actions .rs2-keys{margin-left:2px}
.rln-actions .bp3-intent-primary .rs2-kbd{background:rgba(255,255,255,.18);border-color:rgba(255,255,255,.35);color:#fff}
.rln-tabs{margin-top:4px}
.rln-n{font-size:11px;color:var(--rs-muted);font-weight:500}
.rln-muted{color:var(--rs-muted);font-size:12px;line-height:1.5;margin:6px 2px}
.rln-list-head{margin:6px 0}
.rln-list{max-height:220px;overflow:auto}
.rln-clip,.rln-chapter{display:flex;gap:10px;align-items:center;padding:6px 6px;border-radius:7px;cursor:pointer}
.rln-clip:hover,.rln-chapter:hover{background:var(--rs-hover)}
.rln-clip.is-active,.rln-chapter.is-active{background:var(--rs-accent-soft)}
.rln-clip-time{flex:0 0 auto;font-size:11px;font-weight:600;color:var(--rs-accent);background:var(--rs-accent-soft);border-radius:9px;padding:1px 7px;font-variant-numeric:tabular-nums}
.rln-clip-text{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rln-load{display:flex;flex-direction:column;gap:8px;padding-top:6px}
.rln-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.rln-cues{position:relative;max-height:240px;overflow:auto}
.rln-cue{display:flex;gap:10px;align-items:flex-start;padding:5px 6px;border-radius:6px;cursor:pointer;line-height:1.5}
.rln-cue:hover{background:var(--rs-hover)}.rln-active{background:var(--rs-accent-soft)}
.rln-cue-time{user-select:none;-webkit-user-select:none;font-variant-numeric:tabular-nums;color:var(--rs-muted);font-size:11px;flex:0 0 auto;padding-top:2px}.rln-cue-text{flex:1}
.rln-selection{position:sticky;top:0;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;margin-bottom:4px;border-radius:8px;background:var(--rs-surface);box-shadow:var(--rs-shadow);font-size:12px;color:var(--rs-muted)}
.rln-error{display:flex;gap:6px;align-items:center;margin-top:8px;padding:8px 10px;border-radius:7px;background:var(--rs-warning-soft);color:var(--rs-warning);font-size:12px}
.rln-foot{display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin-top:10px;padding-top:8px;border-top:1px solid var(--rs-border);font-size:11px;color:var(--rs-muted)}
.rln-mini{display:flex;align-items:center;gap:2px}.rln-mini-time{font-size:12px;font-variant-numeric:tabular-nums;color:var(--rs-muted);padding:0 2px}
.rln-pill{display:inline-flex;align-items:center;gap:4px;padding:0 8px;height:20px;border-radius:10px;border:1px solid color-mix(in srgb,var(--rs-accent,#2d72d2) 45%,transparent);background:color-mix(in srgb,var(--rs-accent,#2d72d2) 10%,transparent);color:var(--rs-fg)!important;font-size:12px;cursor:pointer;vertical-align:middle;font-variant-numeric:tabular-nums;transition:background .15s}
.rln-pill:hover{background:color-mix(in srgb,var(--rs-accent,#2d72d2) 22%,transparent)}
.rln-pill-bad{border-color:rgba(205,66,70,.5);background:rgba(205,66,70,.08)}
.rln-tip{max-width:320px;font-size:12px;line-height:1.5}.rln-tip b{display:block;margin-bottom:2px}.rln-tip i{display:block;opacity:.85;font-style:normal;margin-top:4px}.rln-tip small{display:block;opacity:.6;margin-top:6px}
`;

export default defineExtension({
  id: 'roam-listening-notes', prefix: 'rln', title: ['Roam Suite：听写笔记', 'Roam Suite: Listening Notes'], css,
  setup(ctx) {
    const store = createStore(ctx);
    ctx.dispose(watchCaret());
    const dock = ctx.dock('listening', () => ctx.t('听写笔记', 'Listening Notes'), () => <ListeningDock ctx={ctx} store={store} />, { mini: () => <MiniPlayer ctx={ctx} store={store} />, size: { w: 420, h: 640 }, onClose: () => store.suspend() });
    const ensure = () => { if (!dock.isOpen()) dock.open(); };
    /** Plays a clip; the player starts at the right place as soon as it is ready. */
    const playClip = async (clip: { source: string; start: number; end?: number }) => { ensure(); if (await store.loadPage(clip.source)) store.playRange(clip.start, clip.end); };

    // Inline clip pill: {{audio-clip: [[Source]] 01:02–01:15}}; hover shows the transcript slice when loaded.
    function ClipPill({ args }: InlineProps) {
      const clip = parseClip(args);
      if (!clip) return <span className="rln-pill rln-pill-bad" title={ctx.t('无法识别的片段格式', 'Unrecognised clip')}>♪ {args.join(' ')}</span>;
      const label = `${pillTime(clip.start)}${clip.end !== undefined ? `–${pillTime(clip.end)}` : ''}`;
      const exact = `${clipTime(clip.start)}${clip.end !== undefined ? `–${clipTime(clip.end)}` : ''}`;
      const s = store.get();
      const said = store.page() === clip.source && s.cues.length ? cuesBetween(s.cues, clip.start, clip.end) : '';
      const tip = <div className="rln-tip"><b>{clip.source}</b>{exact}{said && <i>“{said.length > 220 ? `${said.slice(0, 220)}…` : said}”</i>}<small>{ctx.t('点击播放 · Shift+点击打开来源', 'Click to play · Shift+click opens the source')}</small></div>;
      return (
        <BPTooltip content={tip} position={Position.TOP} hoverOpenDelay={250}>
          <button type="button" className="rln-pill dont-unfocus-block"
            onMouseDown={e => { e.preventDefault(); e.stopPropagation(); }}
            onClick={e => {
              e.stopPropagation();
              if (e.shiftKey) { const uid = ctx.api.pull('[:block/uid]', [':node/title', clip.source])?.[':block/uid']; if (uid) void ctx.navigate(uid, true); return; }
              void playClip(clip).catch(err => store.setError(String(err instanceof Error ? err.message : err)));
            }}>▶ {label}</button>
        </BPTooltip>
      );
    }
    ctx.inline('audio-clip', ClipPill, { inline: true });

    /** Plays the first clip in the block being edited (or the focused block). */
    const playBlock = async () => {
      const uid = ctx.api.ui.getFocusedBlock()?.['block-uid']; if (!uid) return;
      const clip = clipIn(liveString(ctx.api, uid) ?? '');
      if (!clip) { ctx.toast(ctx.t('这个块里没有片段。', 'This block has no clip.'), 'warning'); return; }
      await playClip(clip);
    };
    const skip = () => ctx.settings.get<number>('skip', 5);
    const withPlayer = (run: () => unknown) => () => { if (store.get().player) return run(); ctx.toast(ctx.t('请先载入音频。', 'Load a recording first.'), 'warning'); };
    const actions = {
      // The dock holds the player, so playing brings a closed dock back.
      toggle: () => { ensure(); store.toggle(); }, back: () => store.seekBy(-skip()), forward: () => store.seekBy(skip()),
      timestamp: () => insertOrAppend(ctx, store, store.timestamp(), 'shortcut'),
      markA: () => store.markA(), markB: () => store.markB(), clip: () => insertOrAppend(ctx, store, store.clip(), 'shortcut'),
      mute: () => store.toggleMute(), volumeUp: () => store.volumeBy(0.1), volumeDown: () => store.volumeBy(-0.1), loop: () => store.toggleLoop(),
    };
    ctx.palette('打开播放器', 'Open player', () => ensure());
    // Default hotkeys only: everyone can change them under Settings → Hotkeys. They work while typing in a
    // block, which is the point: take notes, keep listening.
    ctx.palette('播放/暂停', 'Play / pause', withPlayer(actions.toggle), 'alt-shift-k');
    ctx.palette('后退', 'Back', withPlayer(actions.back), 'alt-shift-j');
    ctx.palette('前进', 'Forward', withPlayer(actions.forward), 'alt-shift-l');
    ctx.palette('插入当前时间点', 'Insert current timestamp', withPlayer(actions.timestamp), 'alt-shift-t');
    ctx.palette('标记 A', 'Mark A', withPlayer(actions.markA), 'alt-shift-a');
    ctx.palette('标记 B', 'Mark B', withPlayer(actions.markB), 'alt-shift-b');
    ctx.palette('插入 A–B 片段', 'Insert A–B clip', withPlayer(actions.clip), 'alt-shift-c');
    ctx.palette('A–B 循环', 'Loop A–B', withPlayer(actions.loop), 'alt-shift-r');
    ctx.palette('播放这个块里的片段', 'Play the clip in this block', playBlock, 'alt-shift-p');
    ctx.palette('静音', 'Mute', withPlayer(actions.mute), 'alt-shift-m');
    ctx.palette('音量加大', 'Volume up', withPlayer(actions.volumeUp), 'alt-shift-up');
    ctx.palette('音量减小', 'Volume down', withPlayer(actions.volumeDown), 'alt-shift-down');
    ctx.palette('快进快退改为 10 秒', 'Skip by 10 seconds', () => void ctx.settings.set('skip', 10));
    ctx.palette('快进快退改为 5 秒', 'Skip by 5 seconds', () => void ctx.settings.set('skip', 5));
    ctx.slash('插入时间点', 'Insert audio timestamp', () => store.timestamp() ?? '');
    ctx.topbar('headset', '听写笔记', 'Listening Notes', () => (dock.isOpen() ? dock.close() : dock.open()));
    ctx.shortcuts([
      { keys: '⌥ ⇧ T', zh: '在光标处插入当前时间点', en: 'Insert the current time at the cursor' },
      { keys: '⌥ ⇧ K', zh: '播放 / 暂停', en: 'Play / pause' },
      { keys: '⌥ ⇧ J', zh: '后退（默认 5 秒）', en: 'Back (5 s by default)' },
      { keys: '⌥ ⇧ L', zh: '前进（默认 5 秒）', en: 'Forward (5 s by default)' },
      { keys: '⌥ ⇧ A', zh: '标记 A', en: 'Mark A' },
      { keys: '⌥ ⇧ B', zh: '标记 B', en: 'Mark B' },
      { keys: '⌥ ⇧ C', zh: '插入 A–B 片段', en: 'Insert the A–B clip' },
      { keys: '⌥ ⇧ R', zh: 'A–B 循环', en: 'Loop A–B' },
      { keys: '⌥ ⇧ P', zh: '播放这个块里的片段', en: 'Play the clip in this block' },
      { keys: '⌥ ⇧ M', zh: '静音', en: 'Mute' },
      { keys: '⌥ ⇧ ↑', zh: '音量加大', en: 'Volume up' },
      { keys: '⌥ ⇧ ↓', zh: '音量减小', en: 'Volume down' },
    ]);

    // Roam video blocks: listen here, and turn native {{[[video-timestamp]]}} children into clips.
    const openBlock = async (uid: string) => {
      const p = ctx.api.pull('[:block/string {:block/children [:block/uid :block/string]}]', [':block/uid', uid]);
      const url = mediaUrlIn(p?.[':block/string'] ?? '');
      if (!url) { ctx.toast(ctx.t('这个块里没有 YouTube 或音频链接。', 'No YouTube or audio link in this block.'), 'warning'); return; }
      ensure();
      const source = await store.loadUrl(url, '');
      const stamps = (p?.[':block/children'] ?? []).map((c: any) => ({ uid: c[':block/uid'], text: c[':block/string'] ?? '', t: nativeTimestamp(c[':block/string'] ?? '') })).filter((c: any) => c.t !== null);
      if (stamps.length && source?.page) {
        const page = source.page;
        ctx.toast(ctx.t(`这个视频下有 ${stamps.length} 个 Roam 原生时间戳。`, `This video has ${stamps.length} native Roam timestamps.`), 'primary', {
          text: ctx.t('转成可回放片段', 'Turn into clips'), icon: 'exchange',
          // Read again: the message can stay open for a while.
          onClick: () => void ctx.writes.review(ctx.t('把原生时间戳转成片段', 'Turn native timestamps into clips'), stamps.map((c: any) => ({ ...c, text: liveString(ctx.api, c.uid) ?? '' })).filter((c: any) => nativeTimestamp(c.text) !== null).map((c: any) => ({ kind: 'update' as const, uid: c.uid, before: c.text, after: c.text.replace(/\{\{\s*(?:\[\[)?video-timestamp(?:\]\])?\s*:[^}]*\}\}/i, () => clipMarkup(page, c.t)) }))).catch(e => ctx.toast(String(e instanceof Error ? e.message : e), 'danger')),
        });
      }
    };
    ctx.blockMenu('用听写笔记打开', 'Open in Listening Notes', openBlock);

    (window as any).roamSuiteListening = { store, open: ensure, openBlock, sample: () => trySample() };
    ctx.dispose(() => { delete (window as any).roamSuiteListening; });

    // First-run sample: a public-domain clip and a page that shows the workflow.
    async function trySample() {
      ensure();
      const source = await store.loadUrl('https://www.youtube.com/watch?v=jNQXAC9IVRw', 'Me at the zoo');
      if (!source) return;
      await ctx.sample('Listening Notes Sample', [
        'This sample page is fictional. The player on the right is playing a 19-second public video.',
        `Click a clip to replay it: the elephants {{audio-clip: [[${source.page}]] 00:05–00:10}}`,
        'Now click into the empty block below, press ⌥⇧K (Alt+Shift+K) to play, and ⌥⇧T to drop a timestamp while you type.',
        '',
      ]);
    }
    ctx.palette('用示例试试', 'Try with a sample', () => void trySample());
  },
});
