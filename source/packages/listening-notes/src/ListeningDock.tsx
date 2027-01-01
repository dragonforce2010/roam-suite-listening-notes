import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Button, Classes, Icon, InputGroup, Menu, MenuItem, Popover, Position, Tab } from '@blueprintjs/core';
import type { Ctx } from '../../core/src/v2/runtime.tsx';
import { Keys, Tabs } from '../../core/src/v2/ui.tsx';
import { uidFromBlockId } from '../../core/src/v2/model.ts';
import { liveString } from '../../core/src/v2/writes.ts';
import { parseSubtitles } from '../../audio/src/subtitles.ts';
import { clipTime, detectKind, formatTime, parseRss, pillTime } from './model.ts';
import type { Episode } from './model.ts';
import { isPrivateUrl } from './sources.ts';
import type { Recent, Store } from './store.ts';

const BPPopover = Popover as unknown as React.ComponentType<any>;
const BPMenu = Menu as unknown as React.ComponentType<any>;
const BPMenuItem = MenuItem as unknown as React.ComponentType<any>;

/**
 * Where the cursor was in the block being edited, so a click in the dock that ends editing can still
 * insert there. It lasts only as long as the user stays in the dock (see `watchCaret`).
 */
let lastCaret: { uid: string; pos: number; text: string } | null = null;
const rememberCaret = () => {
  const ta = document.activeElement as HTMLTextAreaElement | null;
  if (ta?.tagName === 'TEXTAREA' && ta.classList.contains('rm-block-input')) { const uid = uidFromBlockId(ta.id); if (uid) lastCaret = { uid, pos: ta.selectionEnd, text: ta.value }; }
};
/** Any click, key or focus outside the dock means the user moved on: forget the remembered cursor. */
export function watchCaret(): () => void {
  const forget = (e: Event) => { if (!(e.target as Element | null)?.closest?.('.rln-dock')) lastCaret = null; };
  const events = ['pointerdown', 'keydown', 'focusin'];
  for (const name of events) document.addEventListener(name, forget, true);
  return () => { lastCaret = null; for (const name of events) document.removeEventListener(name, forget, true); };
}
/**
 * Keeps the block editor focused while dock buttons are clicked (seen in Roam: clicks ended editing).
 * Transcript text stays selectable; the caret is remembered instead.
 */
const keepFocus = (e: React.MouseEvent) => { rememberCaret(); if ((e.target as HTMLElement).closest('button, .rln-clip, .rln-chapter')) e.preventDefault(); };

export function insertAtCursor(text: string): boolean {
  const ta = document.activeElement as HTMLTextAreaElement | null;
  if (!ta || ta.tagName !== 'TEXTAREA' || !ta.classList.contains('rm-block-input')) return false;
  // Selected text is kept: the clip goes after it.
  ta.setSelectionRange(ta.selectionEnd, ta.selectionEnd);
  const before = ta.value.slice(0, ta.selectionStart);
  const pad = before && !/\s$/.test(before) ? ' ' : '';
  // execCommand keeps Roam's undo history; fall back to the value setter.
  if (!document.execCommand('insertText', false, `${pad}${text} `)) {
    const v = ta.value, s = ta.selectionStart; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(ta, `${v.slice(0, s)}${pad}${text} ${v.slice(ta.selectionEnd)}`);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
  return true;
}

/** The block's text once Roam has saved what was in the editor; null when that does not happen. */
async function savedText(ctx: Ctx, uid: string, seen: string): Promise<string | null> {
  for (const end = Date.now() + 2000; ;) {
    if (liveString(ctx.api, uid) === seen) return seen;
    if (Date.now() >= end) return null;
    await new Promise(r => setTimeout(r, 40));
  }
}

/** `from`: what asked for it. Only a click in the dock may use the remembered cursor; a shortcut never does. */
export async function insertOrAppend(ctx: Ctx, store: Store, text: string | null, from: 'dock' | 'selection' | 'shortcut' = 'dock') {
  try { await insert(ctx, store, text, from); }
  catch (e) { ctx.toast(`${ctx.t('没有插入', 'Nothing was inserted')}: ${e instanceof Error ? e.message : String(e)}`, 'danger'); }
}
async function insert(ctx: Ctx, store: Store, text: string | null, from: 'dock' | 'selection' | 'shortcut') {
  if (!text) { ctx.toast(ctx.t('先载入音频（片段需要先标记 A）。', 'Load audio first (a clip needs an A mark).'), 'warning'); return; }
  if (from === 'selection') {
    // (seen in Roam) with transcript text selected, typing into the still-focused block went nowhere:
    // leave the block first so Roam saves it, then write at the remembered caret.
    const ta = document.activeElement as HTMLTextAreaElement | null;
    if (ta?.tagName === 'TEXTAREA') { rememberCaret(); ta.blur(); }
  } else if (insertAtCursor(text)) return;
  if (lastCaret && from !== 'shortcut') {
    const { uid, pos, text: seen } = lastCaret; lastCaret = null;
    // Writing replaces the whole block, so its stored text must be what the user saw while typing.
    const before = await savedText(ctx, uid, seen);
    if (before === null) {
      ctx.toast(ctx.t('这个块的内容和刚才编辑时不一样，所以没有插入。请点进块里再试一次。', 'The block no longer has the text you were editing, so nothing was inserted. Click into it and try again.'), 'warning');
      return;
    }
    const head = before.slice(0, pos);
    await ctx.api.data.block.update({ block: { uid, string: `${head}${head && !/\s$/.test(head) ? ' ' : ''}${text} ${before.slice(pos)}`.replace(/ +$/, '') } });
    return;
  }
  const page = store.get().source?.pageUid, title = store.page(); if (!page) return;
  if (!ctx.api.pull('[:node/title]', [':block/uid', page])?.[':node/title']) {
    ctx.toast(ctx.t(`来源页面 [[${title}]] 已被删除。请重新载入这个来源，或先点进要写的块。`, `The source page [[${title}]] was deleted. Load this source again, or click into the block you want to write in.`), 'warning');
    return;
  }
  await ctx.api.data.block.create({ location: { 'parent-uid': page, order: 'last' }, block: { string: text } });
  ctx.toast(ctx.t(`没有正在编辑的块，已添加到 [[${title}]]。`, `No block was being edited; added to [[${title}]].`), 'primary');
}

const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];
const KIND_ICON: Record<string, string> = { youtube: 'video', audio: 'music', rss: 'feed', local: 'folder-close' };
const readable = (s: string) => s.replace(/\{\{[^}]*\}\}/g, '').replace(/\[\[([^\]]+)\]\]/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\s+/g, ' ').trim();

function useTick(ms: number) { const [, tick] = useState(0); useEffect(() => { const t = window.setInterval(() => tick(x => x + 1), ms); return () => clearInterval(t); }, [ms]); }

/** Compact controls shown in the collapsed dock bar. */
export function MiniPlayer({ ctx, store }: { ctx: Ctx; store: Store }) {
  const s = useSyncExternalStore(store.subscribe, store.get); useTick(500);
  const p = s.player; if (!p) return null;
  return <span className="rln-mini" onMouseDown={keepFocus}>
    <Button small minimal icon={p.playing() ? 'pause' : 'play'} onClick={() => store.toggle()} aria-label={ctx.t('播放/暂停', 'Play/pause')} />
    <span className="rln-mini-time">{formatTime(Math.floor(p.time()))}</span>
    <Button small minimal icon="time" onClick={() => void insertOrAppend(ctx, store, store.timestamp())} title={ctx.t('插入时间点（⌥⇧T）', 'Insert timestamp (⌥⇧T)')} />
  </span>;
}

function Seek({ ctx, store }: { ctx: Ctx; store: Store }) {
  const s = store.get(); const p = s.player!;
  const d = p.duration() || 1, pct = (t: number) => `${Math.max(0, Math.min(100, (t / d) * 100))}%`;
  return (
    <div className="rln-seekbar">
      <div className="rln-track"><div className="rln-fill" style={{ width: pct(p.time()) }} />
        {s.a !== null && <div className={`rln-range${s.loop ? ' is-loop' : ''}`} style={{ left: pct(s.a), width: s.b !== null ? `calc(${pct(s.b)} - ${pct(s.a)})` : '2px' }} />}
        {s.chapters.map(c => <span key={c.start} className="rln-tick" style={{ left: pct(c.start) }} title={c.title} />)}
      </div>
      <input type="range" min={0} max={d} step={0.1} value={Math.min(p.time(), d)} onChange={e => store.seek(Number(e.target.value))} aria-label={ctx.t('播放位置', 'Position')} />
    </div>
  );
}

function EmptyLoad({ ctx, store, onEpisodes }: { ctx: Ctx; store: Store; onEpisodes(e: Episode[] | null): void }) {
  const t = ctx.t;
  const [url, setUrl] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const recent = ctx.settings.get<Recent[]>('recent', []);
  const s = store.get();
  const load = async (input = url) => {
    const raw = input.trim(); if (!raw) return;
    try {
      const feedUrl = await store.resolveFeed(raw);
      const kind = feedUrl !== raw ? 'rss' : detectKind(raw);
      if (!kind) { store.setError(t('请输入 YouTube、播客订阅源、Apple Podcasts 或音频文件的链接。', 'Enter a YouTube, podcast feed, Apple Podcasts or audio link.')); return; }
      if (kind === 'rss') {
        store.setError('');
        const r = await fetch(feedUrl).catch(() => null);
        if (!r || !r.ok) throw new Error(t('这个播客源不允许浏览器直接读取。请粘贴某一集的音频链接。', 'This feed does not allow browser access. Paste an episode’s audio link instead.'));
        const feed = parseRss(await r.text());
        if (!feed.episodes.length) throw new Error(t('源里没有找到音频。', 'No audio episodes in this feed.'));
        // The episodes of a private feed are private too, even when only the feed's address shows it.
        onEpisodes(feed.episodes.slice(0, 50).map(e => (isPrivateUrl(feedUrl) ? { ...e, private: true } : e)));
      } else { await store.loadUrl(raw, ''); onEpisodes(null); }
    } catch (e) { store.setError(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <div className="rln-empty rs2-in">
      <div className="rln-empty-icon"><Icon icon="headset" iconSize={22} /></div>
      <h4>{t('边听边记', 'Listen and take notes')}</h4>
      <p>{t('载入后在任意块里写笔记，按 ⌥⇧T 插入可回放的时间点。', 'Write in any block while it plays; ⌥⇧T drops a replayable timestamp.')}</p>
      <InputGroup large leftIcon="link" placeholder={t('YouTube、播客或音频链接', 'YouTube, podcast or audio link')} value={url}
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setUrl(e.target.value)} onKeyDown={(e: React.KeyboardEvent) => { if (e.key === 'Enter') void load(); }}
        rightElement={<Button intent="primary" loading={s.busy} onClick={() => void load()}>{t('载入', 'Load')}</Button>} />
      <div className="rln-kinds"><span>YouTube</span><span>{t('播客订阅源', 'Podcast feeds')}</span><span>Apple Podcasts</span><span>{t('音频链接', 'Audio links')}</span>
        <button type="button" className="rln-file" onClick={() => file.current?.click()}><Icon icon="folder-open" iconSize={12} />{t('本地文件…', 'Local file…')}</button>
        <input ref={file} type="file" accept="audio/*,video/*" style={{ display: 'none' }} onChange={e => { const f = e.target.files?.[0]; if (f) void store.loadFile(f); e.target.value = ''; }} />
      </div>
      {recent.length > 0 && <div className="rln-recent"><div className="rln-label">{t('最近', 'Recent')}</div>{recent.map(r => (
        <button type="button" key={r.url} className="rln-recent-row" onClick={() => void store.loadRecent(r)}><Icon icon={KIND_ICON[r.kind] as any} iconSize={12} /><span className="rln-recent-title">{r.title}</span></button>
      ))}</div>}
      {!recent.length && <Button minimal small icon="lab-test" onClick={() => (window as any).roamSuiteListening?.sample?.()}>{t('用示例试试', 'Try with a sample')}</Button>}
      <p className="rln-privacy"><Icon icon="lock" iconSize={11} />{t('本地文件只在浏览器里播放，从不上传。', 'Local files play in your browser and are never uploaded.')}</p>
    </div>
  );
}

export function ListeningDock({ ctx, store }: { ctx: Ctx; store: Store }) {
  const t = ctx.t;
  const s = useSyncExternalStore(store.subscribe, store.get);
  useTick(250);
  const [episodes, setEpisodes] = useState<Episode[] | null>(null);
  const [subs, setSubs] = useState('');
  const [tab, setTab] = useState('clips');
  const [selection, setSelection] = useState<{ text: string; start: number; end: number } | null>(null);
  const subFile = useRef<HTMLInputElement>(null);
  const mediaHost = useRef<HTMLDivElement>(null);
  const p = s.player, rate = s.rate, page = store.page();
  useEffect(() => { const host = mediaHost.current; if (host && p) host.replaceChildren(p.element); }, [p]);
  const clips = useMemo(() => (s.source ? store.clips() : []), [s.source, s.player, Math.floor((p?.time() ?? 0) / 3)]);
  const time = p ? p.time() : 0, duration = p ? p.duration() : 0;
  const skip = ctx.settings.get<number>('skip', 5);
  const currentChapter = [...s.chapters].reverse().find(c => c.start <= time);

  if (!s.source || !p) return (
    <div className="rln" onMouseDown={keepFocus}>
      {!episodes ? <EmptyLoad ctx={ctx} store={store} onEpisodes={setEpisodes} /> : (
        <div className="rln-episodes-wrap rs2-in">
          <div className="rln-episodes-head"><Button minimal small icon="arrow-left" onClick={() => setEpisodes(null)}>{t('返回', 'Back')}</Button><span>{t(`${episodes.length} 集`, `${episodes.length} episodes`)}</span></div>
          <div className="rln-episodes">{episodes.map(ep => (
            <button type="button" key={ep.url} className="rln-episode" onClick={() => void store.loadEpisode(ep)}>
              <Icon icon="music" iconSize={12} /><span className="rln-episode-title">{ep.title}</span>
              {(ep.chapters || ep.transcript) && <span className="rln-episode-extras">{ep.chapters && <Icon icon="list" iconSize={11} title={t('有章节', 'Chapters')} />}{ep.transcript && <Icon icon="manually-entered-data" iconSize={11} title={t('有转写', 'Transcript')} />}</span>}
              {ep.date && <span className="rln-episode-date">{new Date(ep.date).toLocaleDateString()}</span>}
            </button>
          ))}</div>
        </div>
      )}
      {s.error && <div className="rln-error"><Icon icon="warning-sign" iconSize={12} />{s.error}</div>}
    </div>
  );

  const rateMenu = <BPMenu>{RATES.map(r => <BPMenuItem key={r} text={`${r}×`} active={r === rate} onClick={() => store.rate(r)} />)}</BPMenu>;
  const insertSelection = () => {
    const sel = selection; if (!page || !sel) return;
    setSelection(null); window.getSelection()?.removeAllRanges();
    void insertOrAppend(ctx, store, `${sel.text} {{audio-clip: [[${page}]] ${clipTime(sel.start)}–${clipTime(sel.end)}}}`, 'selection');
  };
  const onCueMouseUp = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('.rln-selection')) return;
    const sel = window.getSelection(); const text = sel?.toString().replace(/\s+/g, ' ').trim() ?? '';
    if (!sel || !text) { setSelection(null); return; }
    const a = (sel.anchorNode?.parentElement as HTMLElement | null)?.closest<HTMLElement>('.rln-cue'), b = (sel.focusNode?.parentElement as HTMLElement | null)?.closest<HTMLElement>('.rln-cue');
    if (!a || !b) { setSelection(null); return; }
    const i = Math.min(Number(a.dataset.i), Number(b.dataset.i)), j = Math.max(Number(a.dataset.i), Number(b.dataset.i));
    setSelection({ text, start: s.cues[i].start, end: s.cues[j].end });
  };

  return (
    <div className="rln" onMouseDown={keepFocus}>
      <div className="rln-source">
        <span className={`rln-kind is-${s.source.kind}`}><Icon icon={KIND_ICON[s.source.kind] as any} iconSize={11} /></span>
        {page ? <a href="#" title={page} onClick={e => { e.preventDefault(); void ctx.navigate(s.source!.pageUid!, e.shiftKey); }}>{page}</a> : <span className="rln-source-new">{s.source.title}</span>}
        <Button minimal small icon="cross" title={t('换一个来源', 'Change source')} onClick={() => { store.unload(); setEpisodes(null); }} />
      </div>
      <div ref={mediaHost} className={`rln-media rln-${s.source.kind}`} />
      {s.source.kind !== 'youtube' && <div className="rln-audio-card"><Icon icon="music" iconSize={18} /><div><strong>{s.source.title}</strong>{currentChapter && <span>{currentChapter.title}</span>}</div></div>}
      <Seek ctx={ctx} store={store} />
      <div className="rln-transport">
        <span className="rln-time">{formatTime(Math.floor(time))}</span>
        <div className="rln-transport-main">
          <Button minimal className="rln-skip" onClick={() => store.seekBy(-skip)} title={t(`后退 ${skip} 秒（⌥⇧J）`, `Back ${skip} s (⌥⇧J)`)}><Icon icon="reset" iconSize={14} /><span>{skip}</span></Button>
          <Button className="rln-play" intent="primary" icon={p.playing() ? 'pause' : 'play'} onClick={() => store.toggle()} title={t('播放/暂停（⌥⇧K）', 'Play/pause (⌥⇧K)')} aria-label={t('播放/暂停', 'Play/pause')} />
          <Button minimal className="rln-skip" onClick={() => store.seekBy(skip)} title={t(`前进 ${skip} 秒（⌥⇧L）`, `Forward ${skip} s (⌥⇧L)`)}><span>{skip}</span><Icon icon="repeat" iconSize={14} /></Button>
        </div>
        <span className="rln-time is-end">{duration ? formatTime(Math.round(duration)) : '--:--'}</span>
      </div>
      <div className="rln-tools">
        <BPPopover content={rateMenu} position={Position.TOP}><Button small minimal className="rln-chip">{rate}×</Button></BPPopover>
        <Button small minimal icon={p.muted() || p.volume() === 0 ? 'volume-off' : p.volume() < 0.5 ? 'volume-down' : 'volume-up'} onClick={() => store.toggleMute()} title={t('静音（⌥⇧M）；⌥⇧↑ / ⌥⇧↓ 调音量', 'Mute (⌥⇧M); ⌥⇧↑ / ⌥⇧↓ for volume')} />
        <span className="rln-tools-gap" />
        <Button small className="rln-mark" onClick={() => store.markA()} title="⌥⇧A">A <span>{s.a === null ? '—' : pillTime(s.a)}</span></Button>
        <Button small className="rln-mark" onClick={() => store.markB()} title="⌥⇧B">B <span>{s.b === null ? '—' : pillTime(s.b)}</span></Button>
        <Button small minimal icon="repeat" active={s.loop} disabled={s.a === null || s.b === null} onClick={() => store.toggleLoop()} title={t('A–B 循环（⌥⇧R）', 'Loop A–B (⌥⇧R)')} />
      </div>
      <div className="rln-actions rln-ab">
        <Button intent="primary" icon="time" className="rln-stamp" disabled={!page} onClick={() => void insertOrAppend(ctx, store, store.timestamp())}>{t('插入时间点', 'Insert timestamp')} <Keys keys="⌥⇧T" /></Button>
        <Button icon="cut" disabled={s.a === null || !page} onClick={() => void insertOrAppend(ctx, store, store.clip())}>{t('插入片段', 'Insert clip')} <Keys keys="⌥⇧C" /></Button>
      </div>
      <Tabs id="rln-tabs" renderActiveTabPanelOnly selectedTabId={tab} onChange={(id: string) => setTab(id)} className="rln-tabs">
        <Tab id="clips" title={<>{t('片段', 'Clips')} <span className="rln-n">{clips.length}</span></>} panel={
          !clips.length ? <p className="rln-muted">{t('还没有片段。写笔记时按 ⌥⇧T，或标记 A、B 后插入片段。', 'No clips yet. Press ⌥⇧T while writing, or mark A and B and insert a clip.')}</p> : <div>
            <div className="rln-list-head">{s.queue ? <Button small icon="stop" onClick={() => store.stopQueue()}>{t(`停止连播 · ${s.queueIndex + 1}/${s.queue.length}`, `Stop review · ${s.queueIndex + 1}/${s.queue.length}`)}</Button> : <Button small icon="play" onClick={() => store.playAll(clips)}>{t('按顺序连播所有片段', 'Play every clip in order')}</Button>}</div>
            <div className="rln-list">{clips.map((c, i) => (
              <div key={`${c.blockUid}-${c.start}`} className={`rln-clip${s.queue?.[s.queueIndex]?.blockUid === c.blockUid && s.queue?.[s.queueIndex]?.start === c.start ? ' is-active' : ''}`} onClick={() => store.playRange(c.start, c.end)} role="button" data-i={i}>
                <span className="rln-clip-time">{pillTime(c.start)}{c.end !== undefined && `–${pillTime(c.end)}`}</span>
                <span className="rln-clip-text">{readable(c.text) || t('（片段）', '(clip)')}</span>
                <Button minimal small icon="share" title={t('在侧栏打开这个块', 'Open the block in the sidebar')} onClick={(e: React.MouseEvent) => { e.stopPropagation(); void ctx.navigate(c.blockUid, true); }} />
              </div>
            ))}</div>
          </div>} />
        <Tab id="transcript" title={<>{t('字幕', 'Transcript')} <span className="rln-n">{s.cues.length || ''}</span></>} panel={
          !s.cues.length ? (
            <div className="rln-load">
              <textarea className={`${Classes.INPUT} ${Classes.FILL}`} rows={4} placeholder={t('粘贴 SRT / WebVTT 字幕', 'Paste SRT / WebVTT subtitles')} value={subs} onChange={e => setSubs(e.target.value)} aria-label={t('字幕文本', 'Subtitle text')} />
              <div className="rln-row">
                <Button intent="primary" small onClick={() => { const r = parseSubtitles(subs); if (!r.cues.length) store.setError(t('没有识别到字幕行。', 'No subtitle lines found.')); else store.setCues(r.cues); }}>{t('载入字幕', 'Load transcript')}</Button>
                <Button small icon="folder-open" onClick={() => subFile.current?.click()}>{t('选择字幕文件…', 'Choose a subtitle file…')}</Button>
                <input ref={subFile} type="file" accept=".srt,.vtt,text/vtt" style={{ display: 'none' }} onChange={async e => { const f = e.target.files?.[0]; if (f) setSubs(await f.text()); e.target.value = ''; }} />
              </div>
              <p className="rln-muted">{t('播客订阅源自带转写时会自动载入。', 'Podcast transcripts from the feed load automatically.')}</p>
            </div>
          ) : (
            <div className="rln-cues" onMouseUp={onCueMouseUp}>
              {selection && <div className="rln-selection rs2-in"><span>{t('选中了一段字幕', 'Selected transcript')}</span><Button small intent="primary" icon="cut"
                // (seen in Roam) the mouseup re-rendered the selection bar, so a real click never fired: act on mousedown.
                onMouseDown={(e: React.MouseEvent) => { e.preventDefault(); e.stopPropagation(); insertSelection(); }}
                onClick={(e: React.MouseEvent) => { if (e.detail === 0) insertSelection(); }}>{t('插入为片段', 'Insert as clip')}</Button></div>}
              {s.cues.map((c, i) => {
                const active = time >= c.start && time < c.end;
                return <div key={i} data-i={i} className={`rln-cue${active ? ' rln-active' : ''}`} onClick={() => { if (!window.getSelection()?.toString()) store.seek(c.start); }} role="button">
                  <span className="rln-cue-time">{pillTime(c.start)}</span><span className="rln-cue-text">{c.text}</span>
                </div>;
              })}
            </div>
          )} />
        {s.chapters.length > 0 && <Tab id="chapters" title={<>{t('章节', 'Chapters')} <span className="rln-n">{s.chapters.length}</span></>} panel={
          <div className="rln-list">{s.chapters.map(c => <div key={c.start} className={`rln-chapter${currentChapter === c ? ' is-active' : ''}`} onClick={() => store.seek(c.start)} role="button"><span className="rln-clip-time">{pillTime(c.start)}</span><span>{c.title}</span></div>)}</div>} />}
      </Tabs>
      {s.error && <div className="rln-error"><Icon icon="warning-sign" iconSize={12} />{s.error}</div>}
      <div className="rln-foot"><Keys keys="⌥⇧T" /> {t('时间点', 'timestamp')} <Keys keys="⌥⇧K" /> {t('播放', 'play')} <Keys keys="⌥⇧J" /><Keys keys="⌥⇧L" /> {t('快退 / 快进', 'back / forward')}</div>
    </div>
  );
}
