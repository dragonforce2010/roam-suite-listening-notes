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

export interface PrivateUrls { get(pageUid: string): string | undefined; set(pageUid: string, url: string): Promise<void> }
export interface SavedSource { uid: string; url?: string; kind?: SourceKind; empty: boolean }

export function readSourcePage(api: any, title: string, secrets: PrivateUrls): SavedSource | null {
  const page = api.pull('[:block/uid {:block/children [:block/string]}]', [':node/title', title]);
  if (!page) return null;
  const { url, kind } = readSourceAttributes((page[':block/children'] ?? []).map((c: any) => c[':block/string'] ?? ''));
  return { uid: page[':block/uid'], empty: !page[':block/children']?.length, kind, url: url === PRIVATE_NOTE ? secrets.get(page[':block/uid']) : url };
}

const sameSource = (a: string, b: string) => a === b || (youtubeId(a) !== null && youtubeId(a) === youtubeId(b));

/**
 * The page of this recording, created when there is none. A page with the same title that belongs to
 * another recording, or is an ordinary page of the user, is left alone: this one gets its own title.
 * A page without any content exists only because something links to it, so the recording takes it.
 */
export async function ensureSourcePage(api: any, source: Source, secrets: PrivateUrls): Promise<string> {
  const base = pageTitleFor(source.title);
  for (let n = 0; ; n++) {
    const title = n === 0 ? base : `${base} (${n === 1 ? 'recording' : `recording ${n}`})`;
    const saved = readSourcePage(api, title, secrets);
    if (saved?.url && sameSource(saved.url, source.url)) return title;
    if (saved && !saved.empty) continue;
    const uid = saved?.uid ?? api.util.generateUID(), hidden = source.private || isPrivateUrl(source.url);
    if (hidden) await secrets.set(uid, source.url);
    if (!saved) await api.data.page.create({ page: { title, uid } });
    for (const [i, line] of sourceAttributes(hidden ? { ...source, url: PRIVATE_NOTE } : source).entries()) await api.data.block.create({ location: { 'parent-uid': uid, order: i }, block: { string: line } });
    return title;
  }
}
