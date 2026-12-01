import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button, Classes, HTMLSelect, InputGroup, Tab, Tag } from '@blueprintjs/core';
import type { Ctx } from '../../core/src/v2/runtime.tsx';
import { Callout, Tabs } from '../../core/src/v2/ui.tsx';
import { parseSubtitles } from '../../audio/src/subtitles.ts';
import { clipTime, detectKind, formatTime, parseRss } from './model.ts';
import type { Episode } from './model.ts';
import type { Store } from './store.ts';

/** Keeps the block editor focused while dock buttons are clicked (seen in Roam: clicks ended editing). */
const keepFocus = (e: React.MouseEvent) => { if ((e.target as HTMLElement).closest('button, .rln-cue')) e.preventDefault(); };

export function insertAtCursor(text: string): boolean {
  const ta = document.activeElement as HTMLTextAreaElement | null;
  if (!ta || ta.tagName !== 'TEXTAREA' || !ta.classList.contains('rm-block-input')) return false;
  const before = ta.value.slice(0, ta.selectionStart);
  const pad = before && !/\s$/.test(before) ? ' ' : '';
  // execCommand keeps Roam's undo history; fall back to the value setter.
  if (!document.execCommand('insertText', false, `${pad}${text} `)) {
    const v = ta.value, s = ta.selectionStart; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(ta, `${v.slice(0, s)}${pad}${text} ${v.slice(ta.selectionEnd)}`);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
  return true;
}

export async function insertOrAppend(ctx: Ctx, store: Store, text: string | null) {
  if (!text) { ctx.toast(ctx.t('先载入音频（片段需要先标记 A）。', 'Load audio first (a clip needs an A mark).'), 'warning'); return; }
  if (insertAtCursor(text)) return;
  const page = store.get().source?.page; if (!page) return;
  const uid = ctx.api.pull('[:block/uid]', [':node/title', page])?.[':block/uid'];
  await ctx.api.data.block.create({ location: { 'parent-uid': uid, order: 'last' }, block: { string: text } });
  ctx.toast(ctx.t(`没有正在编辑的块，已添加到 [[${page}]]。`, `No block was being edited; added to [[${page}]].`), 'primary');
}

const RATES = ['0.75', '1', '1.25', '1.5', '1.75', '2'];

export function ListeningDock({ ctx, store }: { ctx: Ctx; store: Store }) {
  const t = ctx.t;
  const s = useSyncExternalStore(store.subscribe, store.get);
  const [, tick] = useState(0);
  useEffect(() => { const timer = window.setInterval(() => tick(x => x + 1), 250); return () => clearInterval(timer); }, []);
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [episodes, setEpisodes] = useState<Episode[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [rate, setRate] = useState('1');
  const [subs, setSubs] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const subFile = useRef<HTMLInputElement>(null);
  const mediaHost = useRef<HTMLDivElement>(null);
  const p = s.player;
  useEffect(() => { const host = mediaHost.current; if (host && p) { host.replaceChildren(p.element); } }, [p]);

  const load = async () => {
    const kind = detectKind(url);
    if (!kind) { store.setError(t('请输入 YouTube、音频文件或播客 RSS 的链接。', 'Enter a YouTube, audio file or podcast RSS link.')); return; }
    setBusy(true);
    try {
      if (kind === 'rss') {
        const r = await fetch(url).catch(() => null);
        if (!r || !r.ok) throw new Error(t('这个播客源不允许浏览器直接读取。请粘贴某一集的音频链接。', 'This feed does not allow browser access. Paste an episode’s audio link instead.'));
        const feed = parseRss(await r.text());
        if (!feed.episodes.length) throw new Error(t('源里没有找到音频。', 'No audio episodes in this feed.'));
        setEpisodes(feed.episodes.slice(0, 50));
      } else { await store.loadUrl(url, title); setEpisodes(null); }
    } catch (e) { store.setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const time = p ? p.time() : 0, duration = p ? p.duration() : 0;
  const mark = (v: number | null) => (v === null ? '—' : formatTime(v));

  return (
    <div className="rln" onMouseDown={keepFocus}>
      <Tabs id="rln-tabs" renderActiveTabPanelOnly>
        <Tab id="player" title={t('播放', 'Player')} panel={<div>
          {!s.source || !p ? (
            <div className="rln-load">
              <InputGroup leftIcon="link" placeholder={t('YouTube / 音频 / 播客 RSS 链接', 'YouTube, audio or podcast RSS link')} value={url} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setUrl(e.target.value)} onKeyDown={(e: React.KeyboardEvent) => { if (e.key === 'Enter') void load(); }} />
              <InputGroup leftIcon="tag" placeholder={t('标题（可选，用作来源页面名）', 'Title (optional, used as the source page name)')} value={title} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTitle(e.target.value)} />
              <div className="rln-row">
                <Button intent="primary" icon="play" loading={busy} onClick={() => void load()}>{t('载入', 'Load')}</Button>
                <Button icon="folder-open" onClick={() => file.current?.click()}>{t('选择本地文件…', 'Choose a local file…')}</Button>
                <input ref={file} type="file" accept="audio/*,video/*" style={{ display: 'none' }} onChange={e => { const f = e.target.files?.[0]; if (f) void store.loadFile(f); e.target.value = ''; }} />
              </div>
              {episodes && <div className="rln-episodes">{episodes.map(ep => <Button key={ep.url} minimal alignText="left" fill icon="music" onClick={() => void store.loadUrl(ep.url, ep.title)}>{ep.title}{ep.date && <span className={Classes.TEXT_MUTED}> · {ep.date.slice(0, 16)}</span>}</Button>)}</div>}
              <p className={Classes.TEXT_MUTED}>{t('本地文件只在浏览器里播放，从不上传。', 'Local files play in your browser and are never uploaded.')}</p>
            </div>
          ) : (
            <div>
              <div className="rln-source"><Tag minimal>{s.source.kind}</Tag> <a href="#" onClick={e => { e.preventDefault(); void ctx.navigate(ctx.api.pull('[:block/uid]', [':node/title', s.source!.page])?.[':block/uid'] ?? '', e.shiftKey); }}>{s.source.page}</a>
                <Button minimal small icon="cross" title={t('换一个来源', 'Change source')} onClick={() => { store.unload(); setUrl(''); setTitle(''); setEpisodes(null); }} /></div>
              <div ref={mediaHost} className={`rln-media rln-${s.source.kind}`} />
              <input type="range" className="rln-seek" min={0} max={duration || 1} step={0.1} value={Math.min(time, duration || 1)} onChange={e => store.seek(Number(e.target.value))} aria-label={t('播放位置', 'Position')} />
              <div className="rln-row rln-transport">
                <Button minimal icon="step-backward" title={t('后退 5 秒（⌥⇧J）', 'Back 5 s (⌥⇧J)')} onClick={() => store.seekBy(-5)} />
                <Button intent="primary" icon={p.playing() ? 'pause' : 'play'} title={t('播放/暂停（⌥⇧K）', 'Play/pause (⌥⇧K)')} onClick={() => store.toggle()} />
                <Button minimal icon="step-forward" title={t('前进 5 秒（⌥⇧L）', 'Forward 5 s (⌥⇧L)')} onClick={() => store.seekBy(5)} />
                <span className="rln-time">{formatTime(Math.floor(time))} / {duration ? formatTime(Math.round(duration)) : '--:--'}</span>
                <HTMLSelect minimal value={rate} onChange={e => { setRate(e.currentTarget.value); store.rate(Number(e.currentTarget.value)); }} aria-label={t('倍速', 'Speed')}>{RATES.map(r => <option key={r} value={r}>{r}×</option>)}</HTMLSelect>
              </div>
              <div className="rln-row">
                <Button icon="time" onClick={() => void insertOrAppend(ctx, store, store.timestamp())} title="⌥⇧T">{t('插入时间点', 'Insert timestamp')}</Button>
              </div>
              <div className="rln-row rln-ab">
                <Button small onClick={() => store.markA()} title="⌥⇧A">A {mark(s.a)}</Button>
                <Button small onClick={() => store.markB()} title="⌥⇧B">B {mark(s.b)}</Button>
                <Button small icon="cut" disabled={s.a === null} onClick={() => void insertOrAppend(ctx, store, store.clip())} title="⌥⇧C">{t('插入片段', 'Insert clip')}</Button>
                {s.a !== null && <Button small minimal icon="repeat" title={t('播放 A–B', 'Play A–B')} onClick={() => store.playRange(s.a!, s.b ?? undefined)} />}
              </div>
              <p className={`${Classes.TEXT_MUTED} rln-hint`}>{t('在任意块中写笔记，按 ⌥⇧T 插入当前时间点；点击片段即可回放。', 'Write in any block and press ⌥⇧T to insert the current time; click a clip to replay it.')}</p>
            </div>
          )}
          {s.error && <Callout intent="warning" icon="warning-sign">{s.error}</Callout>}
        </div>} />
        <Tab id="transcript" title={t(`字幕 ${s.cues.length || ''}`, `Transcript ${s.cues.length || ''}`)} disabled={!p} panel={<div>
          {!s.cues.length ? (
            <div className="rln-load">
              <textarea className={`${Classes.INPUT} ${Classes.FILL}`} rows={5} placeholder={t('粘贴 SRT / WebVTT 字幕', 'Paste SRT / WebVTT subtitles')} value={subs} onChange={e => setSubs(e.target.value)} aria-label={t('字幕文本', 'Subtitle text')} />
              <div className="rln-row">
                <Button intent="primary" onClick={() => { const r = parseSubtitles(subs); if (!r.cues.length) store.setError(t('没有识别到字幕行。', 'No subtitle lines found.')); else store.setCues(r.cues); }}>{t('载入字幕', 'Load transcript')}</Button>
                <Button icon="folder-open" onClick={() => subFile.current?.click()}>{t('选择字幕文件…', 'Choose a subtitle file…')}</Button>
                <input ref={subFile} type="file" accept=".srt,.vtt,text/vtt" style={{ display: 'none' }} onChange={async e => { const f = e.target.files?.[0]; if (f) setSubs(await f.text()); e.target.value = ''; }} />
              </div>
            </div>
          ) : (
            <div className="rln-cues">{s.cues.map((c, i) => {
              const active = time >= c.start && time < c.end;
              return <div key={i} className={`rln-cue${active ? ' rln-active' : ''}`} onClick={() => store.seek(c.start)} role="button">
                <span className="rln-cue-time">{clipTime(Math.floor(c.start))}</span><span className="rln-cue-text">{c.text}</span>
                <Button minimal small icon="cut" title={t('把这句插入为片段', 'Insert this line as a clip')} onClick={(e: React.MouseEvent) => { e.stopPropagation(); const page = s.source?.page; if (page) void insertOrAppend(ctx, store, `${c.text} {{audio-clip: [[${page}]] ${clipTime(c.start)}–${clipTime(c.end)}}}`); }} />
              </div>;
            })}</div>
          )}
        </div>} />
      </Tabs>
    </div>
  );
}
