// Which page belongs to a recording, and which addresses may be written into the graph. No DOM.
import { pageTitleFor, readSourceAttributes, sourceAttributes, youtubeId } from './model.ts';
import type { Source, SourceKind } from './model.ts';

const SECRET_PARAM = /token|secret|passw|credential|signature|api.?key|^(?:sig|auth|authorization|key|access|jwt|policy|hash|hmac|expires|x-amz-.*|x-goog-.*)$/i;
/** True for addresses that carry a login or an access token, as paid podcast feeds do. */
export function isPrivateUrl(input: string): boolean {
  let url: URL; try { url = new URL(input); } catch { return false; }
  return !!(url.username || url.password) || [...url.searchParams.keys()].some(key => SECRET_PARAM.test(key));
}

/** Written to the source page instead of a private address; the address itself stays in the extension's settings. */
export const PRIVATE_NOTE = 'private link (kept in the settings of Listening Notes, not in the graph)';

export interface PrivateUrls { get(pageUid: string): string | undefined; set(pageUid: string, url: string): Promise<void>; /** Pages this address was kept for; they may be gone. */ uids(url: string): string[] }
export interface SavedSource { uid: string; title: string; url?: string; kind?: SourceKind; empty: boolean; private: boolean }
export interface PageRef { uid: string; title: string }

/** `page`: a title, or `{ uid }`. */
export function readSourcePage(api: any, page: string | { uid: string }, secrets: PrivateUrls): SavedSource | null {
  const found = api.pull('[:block/uid :node/title {:block/children [:block/string]}]', typeof page === 'string' ? [':node/title', page] : [':block/uid', page.uid]);
  if (found?.[':node/title'] === undefined) return null;
  const { url, kind } = readSourceAttributes((found[':block/children'] ?? []).map((c: any) => c[':block/string'] ?? '')), uid: string = found[':block/uid'];
  return { uid, title: found[':node/title'], empty: !found[':block/children']?.length, kind, private: url === PRIVATE_NOTE, url: url === PRIVATE_NOTE ? secrets.get(uid) : url };
}

/** Local files are told apart by name and size. No `#`: Roam would read a tag. */
export const localAddress = (file: { name: string; size: number }) => `local:${file.name}?size=${file.size}`;
const localName = (url: string) => (url.startsWith('local:') ? url.replace(/\?size=\d+$/, '') : null);
const sameSource = (a: string, b: string) => a === b || (youtubeId(a) !== null && youtubeId(a) === youtubeId(b))
  // Saved by a version that kept only the name.
  || (localName(a) !== null && localName(a) === localName(b) && (a === localName(a) || b === localName(b)));

/** The page of this recording under whatever title it has now, or null. Reads only. */
export function findSourcePage(api: any, source: Source, secrets: PrivateUrls): PageRef | null {
  const attribute = api.pull('[{:block/_refs [:block/string {:block/page [:block/uid]}]}]', [':node/title', 'source-url'])?.[':block/_refs'] ?? [];
  const uids = [...secrets.uids(source.url), ...attribute.filter((b: any) => sameSource(readSourceAttributes([b[':block/string'] ?? '']).url ?? '', source.url)).map((b: any) => b[':block/page']?.[':block/uid'])];
  const pages = [...new Set<string>(uids)].flatMap(uid => { const p = uid ? readSourcePage(api, { uid }, secrets) : null; return p?.url && sameSource(p.url, source.url) ? [p] : []; });
  const page = pages.find(p => p.title === source.title || p.title === pageTitleFor(source.title)) ?? pages[0];
  return page ? { uid: page.uid, title: page.title } : null;
}

/** True when the address itself, its feed or an earlier load says that it must stay out of the graph. */
export const mustHide = (source: Source, secrets: PrivateUrls) => !!source.private || isPrivateUrl(source.url) || secrets.uids(source.url).length > 0;

/**
 * The page of this recording, created when there is none. A page with the same title that belongs to
 * another recording, or is an ordinary page of the user, is left alone: this one gets its own title.
 * A page without any content exists only because something links to it, so the recording takes it.
 */
export async function ensureSourcePage(api: any, source: Source, secrets: PrivateUrls): Promise<PageRef> {
  const known = findSourcePage(api, source, secrets); if (known) return known;
  const base = pageTitleFor(source.title);
  for (let n = 0; ; n++) {
    const title = n === 0 ? base : `${base} (${n === 1 ? 'recording' : `recording ${n}`})`;
    const saved = readSourcePage(api, title, secrets);
    if (saved?.url && sameSource(saved.url, source.url)) return { uid: saved.uid, title };
    if (saved && !saved.empty) continue;
    const uid = saved?.uid ?? api.util.generateUID(), hidden = mustHide(source, secrets);
    if (hidden) await secrets.set(uid, source.url);
    if (!saved) await api.data.page.create({ page: { title, uid } });
    for (const [i, line] of sourceAttributes(hidden ? { ...source, url: PRIVATE_NOTE } : source).entries()) await api.data.block.create({ location: { 'parent-uid': uid, order: i }, block: { string: line } });
    return { uid, title };
  }
}
