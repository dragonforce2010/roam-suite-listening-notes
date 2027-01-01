// Listening Notes: source detection, readable clip markup, RSS episodes. Pure.
import { formatTime, parseTime } from '../../audio/src/model.ts';
import { components } from '../../core/src/v2/model.ts';
export { formatTime, parseTime };

export type SourceKind = 'youtube' | 'audio' | 'rss' | 'local';
export interface Source { kind: SourceKind; url: string; title: string; videoId?: string; /** The source page; its title is read from the graph, because it can be renamed. */ pageUid?: string; page?: string; /** The address must not be written into the graph. */ private?: boolean }
export interface Clip { source: string; start: number; end?: number }

/** YouTube video id from watch, youtu.be, shorts, embed and live URLs. */
export function youtubeId(input: string): string | null {
  let url: URL; try { url = new URL(input.trim()); } catch { return null; }
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  const ok = (id: string | null | undefined) => (id && /^[\w-]{11}$/.test(id) ? id : null);
  if (host === 'youtu.be') return ok(url.pathname.slice(1).split('/')[0]);
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') return ok(url.searchParams.get('v'));
    const m = /^\/(?:shorts|embed|live|v)\/([\w-]{11})/.exec(url.pathname); return ok(m?.[1]);
  }
  return null;
}

/** Start time from YouTube `t`/`start` (`90`, `1m30s`, `1h2m3s`). */
export function youtubeStart(input: string): number {
  try {
    const url = new URL(input.trim()); const t = url.searchParams.get('t') ?? url.searchParams.get('start');
    if (!t) return 0; if (/^\d+$/.test(t)) return Number(t);
    const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(t); return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
  } catch { return 0; }
}

export function detectKind(input: string): SourceKind | null {
  if (youtubeId(input)) return 'youtube';
  let url: URL; try { url = new URL(input.trim()); } catch { return null; }
  if (!/^https?:$/.test(url.protocol)) return null;
  if (/\.(xml|rss)$/i.test(url.pathname) || /\/(feed|rss)(\/|$)/i.test(url.pathname) || /(?:feeds?|(?:^|\.)rss)\./i.test(url.hostname)) return 'rss';
  return 'audio';
}

const RANGE = /^(\d+(?::\d{1,2}){0,2}(?:\.\d{1,3})?)\s*(?:[–-]\s*(\d+(?::\d{1,2}){0,2}(?:\.\d{1,3})?))?$/;

/** `{{audio-clip: [[Source]] 00:01–00:03.5}}` — readable without the extension. */
/** mm:ss or h:mm:ss with tenths only when present: readable and precise enough for notes. */
export function clipTime(seconds: number): string {
  const tenths = Math.round(Math.max(0, seconds) * 10), whole = Math.floor(tenths / 10), d = tenths % 10;
  const h = Math.floor(whole / 3600), m = Math.floor(whole / 60) % 60, s = whole % 60, p = (n: number) => String(n).padStart(2, '0');
  return `${h ? `${p(h)}:` : ''}${p(m)}:${p(s)}${d ? `.${d}` : ''}`;
}
export const pillTime = (seconds: number) => clipTime(Math.floor(seconds));

export function clipMarkup(sourcePage: string, start: number, end?: number): string {
  const range = end !== undefined && end > start ? `${clipTime(start)}–${clipTime(end)}` : clipTime(start);
  return `{{audio-clip: [[${sourcePage}]] ${range}}}`;
}

/** The first clip in a block. */
export const clipIn = (text: string): Clip | null => components(text, 'audio-clip').map(parseClip).find(Boolean) ?? null;

/** Parses the component arguments (`[[Source]] 00:01–00:03.5`); tolerant of `|` separators. */
export function parseClip(args: readonly string[]): Clip | null {
  const text = args.join(' ').trim();
  const m = /^\[\[(.+?)\]\]\s*(.*)$/.exec(text); if (!m) return null;
  const r = RANGE.exec(m[2].trim()); if (!r) return null;
  try {
    const start = parseTime(r[1]); const end = r[2] ? parseTime(r[2]) : undefined;
    if (end !== undefined && end <= start) return null;
    return { source: m[1], start, end };
  } catch { return null; }
}

/** Attribute lines stored on a source page; the page is the clip's `[[link]]` target. */
export function sourceAttributes(s: Source): string[] {
  return [`source-url:: ${s.url}`, `source-type:: ${s.kind}`, 'Type:: [[Listening Notes]]'];
}
export function readSourceAttributes(lines: readonly string[]): { url?: string; kind?: SourceKind } {
  const get = (k: string) => lines.map(l => new RegExp(`^${k}::\\s*(.+)$`).exec(l.trim())?.[1]).find(Boolean);
  const kind = get('source-type') as SourceKind | undefined;
  return { url: get('source-url'), kind: kind && ['youtube', 'audio', 'rss', 'local'].includes(kind) ? kind : undefined };
}

/** Page title for a new source: the media title, made safe for `[[ ]]`. */
export const pageTitleFor = (title: string) => title.replace(/[\[\]{}#]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Untitled recording';

export interface Episode { title: string; url: string; date?: string; private?: boolean; chapters?: string; transcript?: { url: string; type: string } }
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…' };
const decode = (s: string) => s.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (whole, dec, hex, name) => {
  if (name) return ENTITIES[name] ?? whole;
  const code = dec ? Number(dec) : parseInt(hex, 16);
  return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : whole;
});
const unxml = (s: string) => decode(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).trim();
/** Titles are often HTML inside XML, so they are encoded twice: `Don&amp;#8217;t`. */
const unhtml = (s: string) => decode(unxml(s)).trim();
/** Episodes with an audio enclosure, newest first as in the feed. */
export function parseRss(xml: string): { title: string; episodes: Episode[] } {
  const channel = unhtml(/<channel[\s\S]*?<title>([\s\S]*?)<\/title>/.exec(xml)?.[1] ?? '');
  const episodes: Episode[] = [];
  for (const item of xml.match(/<item[\s>][\s\S]*?<\/item>/g) ?? []) {
    const url = /<enclosure[^>]*\burl=["']([^"']+)["']/.exec(item)?.[1];
    if (!url) continue;
    const ep: Episode = { title: unhtml(/<title>([\s\S]*?)<\/title>/.exec(item)?.[1] ?? 'Episode'), url: unxml(url), date: unxml(/<pubDate>([\s\S]*?)<\/pubDate>/.exec(item)?.[1] ?? '') || undefined };
    const chapters = /<podcast:chapters[^>]*\burl=["']([^"']+)["']/.exec(item)?.[1]; if (chapters) ep.chapters = unxml(chapters);
    // Prefer timed formats we can read: WebVTT, SRT, then the JSON transcript format.
    const transcripts = [...item.matchAll(/<podcast:transcript\b([^>]*)>/g)].map(m => ({ url: unxml(/\burl=["']([^"']+)["']/.exec(m[1])?.[1] ?? ''), type: (/\btype=["']([^"']+)["']/.exec(m[1])?.[1] ?? '').toLowerCase() })).filter(t => t.url);
    const rank = (t: string) => ['text/vtt', 'application/x-subrip', 'application/srt', 'text/srt', 'application/json'].indexOf(t);
    const best = transcripts.filter(t => rank(t.type) >= 0).sort((a, b) => rank(a.type) - rank(b.type))[0];
    if (best) ep.transcript = best;
    episodes.push(ep);
  }
  return { title: channel, episodes };
}

export interface Chapter { start: number; title: string }
/** Podcast namespace chapters JSON; entries hidden from the table of contents are skipped. */
export function parseChapters(json: any): Chapter[] {
  return (json?.chapters ?? []).filter((c: any) => c && c.toc !== false && typeof c.startTime === 'number').map((c: any) => ({ start: c.startTime, title: String(c.title ?? '') })).sort((a: Chapter, b: Chapter) => a.start - b.start);
}

/** Podcast namespace JSON transcript → timed lines (speaker kept as a prefix). */
export function parseTranscriptJson(json: any): { start: number; end: number; text: string }[] {
  return (json?.segments ?? []).filter((s: any) => typeof s.startTime === 'number' && s.body).map((s: any) => ({ start: s.startTime, end: typeof s.endTime === 'number' ? s.endTime : s.startTime + 2, text: s.speaker ? `${s.speaker}: ${s.body}` : String(s.body) }));
}

/** Apple Podcasts show id, for the iTunes lookup API (which returns the RSS feed URL). */
export const applePodcastId = (url: string) => /podcasts\.apple\.com\/.*\/id(\d+)/.exec(url)?.[1] ?? null;

/** Media URL in a block: Roam video/YouTube components first, then a YouTube or audio link. */
export function mediaUrlIn(text: string): string | null {
  const component = /\{\{\s*(?:\[\[)?(?:video|youtube|audio)(?:\]\])?\s*:\s*(https?:\/\/[^\s}]+)\s*\}\}/i.exec(text)?.[1];
  if (component) return component;
  for (const m of text.matchAll(/https?:\/\/[^\s)\]}]+/g)) if (youtubeId(m[0]) || /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|webm|mp4)(\?|#|$)/i.test(m[0])) return m[0];
  return null;
}

/** Roam's native `{{[[video-timestamp]]: 01:23}}` → seconds. */
export function nativeTimestamp(text: string): number | null {
  const m = /\{\{\s*(?:\[\[)?video-timestamp(?:\]\])?\s*:\s*([\d:]+(?:\.\d+)?)\s*\}\}/i.exec(text);
  if (!m) return null;
  try { return parseTime(m[1]); } catch { return null; }
}

export interface ClipRef extends Clip { blockUid: string; text: string }
/** Every clip of one source, in time order, from `[uid, string]` rows. */
export function clipsOf(rows: readonly [string, string][], source: string): ClipRef[] {
  const out: ClipRef[] = [];
  for (const [uid, text] of rows) for (const args of components(text, 'audio-clip')) {
    const c = parseClip(args); if (c && c.source === source) out.push({ ...c, blockUid: uid, text });
  }
  return out.sort((a, b) => a.start - b.start);
}

/**
 * A clip ends at its end, or with the recording: a point in time plays for 8 s, which can lie beyond it.
 * `ended` counts only near the end: YouTube may still report it just after a jump to the next clip.
 */
export const clipOver = (p: { time: number; end: number; duration: number; ended: boolean }) => (p.ended && p.time >= p.duration - 1) || p.time >= Math.min(p.end, p.duration || Infinity) - 0.04;

/** Transcript text overlapping [start, end) (3 s when the clip has no end). */
export function cuesBetween(cues: readonly { start: number; end: number; text: string }[], start: number, end?: number): string {
  const e = end ?? start + 3;
  return cues.filter(c => c.start < e && c.end > start).map(c => c.text).join(' ');
}
