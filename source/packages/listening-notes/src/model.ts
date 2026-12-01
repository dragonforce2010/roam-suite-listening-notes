// Listening Notes: source detection, readable clip markup, RSS episodes. Pure.
import { formatTime, parseTime } from '../../audio/src/model.ts';
export { formatTime, parseTime };

export type SourceKind = 'youtube' | 'audio' | 'rss' | 'local';
export interface Source { kind: SourceKind; url: string; title: string; videoId?: string; page?: string }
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
  if (/\.(xml|rss)$/i.test(url.pathname) || /\/(feed|rss)(\/|$)/i.test(url.pathname) || /feeds?\./i.test(url.hostname)) return 'rss';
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
export const pageTitleFor = (title: string) => title.replace(/[\[\]#]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Untitled recording';

export interface Episode { title: string; url: string; date?: string }
const unxml = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&').trim();
/** Episodes with an audio enclosure, newest first as in the feed. */
export function parseRss(xml: string): { title: string; episodes: Episode[] } {
  const channel = unxml(/<channel[\s\S]*?<title>([\s\S]*?)<\/title>/.exec(xml)?.[1] ?? '');
  const episodes: Episode[] = [];
  for (const item of xml.match(/<item[\s>][\s\S]*?<\/item>/g) ?? []) {
    const url = /<enclosure[^>]*\burl=["']([^"']+)["']/.exec(item)?.[1];
    if (!url) continue;
    episodes.push({ title: unxml(/<title>([\s\S]*?)<\/title>/.exec(item)?.[1] ?? 'Episode'), url: unxml(url), date: unxml(/<pubDate>([\s\S]*?)<\/pubDate>/.exec(item)?.[1] ?? '') || undefined });
  }
  return { title: channel, episodes };
}

/** Keyboard shortcuts (event.code with Alt+Shift); also available as palette commands. */
export const SHORTCUTS = { KeyK: 'toggle', KeyJ: 'back', KeyL: 'forward', KeyT: 'timestamp', KeyA: 'markA', KeyB: 'markB', KeyC: 'clip' } as const;
