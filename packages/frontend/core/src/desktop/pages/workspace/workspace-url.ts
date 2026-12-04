import { yjsGetPath, yjsObserve } from '@toeverything/infra';
import { distinctUntilChanged, map, type Observable, switchMap } from 'rxjs';
import type { Doc as YDoc } from 'yjs';

/**
 * F-38: a workspace can be in the address by name as well as by id:
 * `/workspace/aorangi-notes/…` and `/workspace/<id>/…` open the same
 * workspace. Ids keep working, and links copied or shared keep using them
 * (they survive renames and work for others); the name is for reading.
 */

/**
 * The workspace's name as it appears in the address: lowercase, words
 * joined with dashes, apostrophes dropped; letters in any script are kept (the browser shows
 * them, the address carries them URL-encoded). `null` when the name has no
 * letters or digits.
 */
export function toWorkspaceSlug(name: string | null | undefined) {
  const slug = (name ?? '')
    .normalize('NFC')
    .toLocaleLowerCase()
    // "Jasper's" reads as one word: drop apostrophes rather than split.
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return slug || null;
}

/**
 * The workspace an address segment names: by id first, then by name. A
 * name shared by more than one workspace names none of them; those open
 * by id.
 */
export function findWorkspaceForUrl<T extends { id: string; name?: string }>(
  segment: string,
  workspaces: T[]
): T | undefined {
  const byId = workspaces.find(w => w.id === segment);
  if (byId) return byId;
  let wanted: string | null;
  try {
    wanted = toWorkspaceSlug(decodeURIComponent(segment));
  } catch {
    return undefined;
  }
  if (!wanted) return undefined;
  const named = workspaces.filter(w => toWorkspaceSlug(w.name) === wanted);
  return named.length === 1 ? named[0] : undefined;
}

/**
 * Per-workspace setting "Use workspace name in URL", in the workspace root
 * doc's synced `meta` map, so it is the same on every device. Off by
 * default.
 */
const USE_NAME_IN_URL_KEY = 'useNameInUrl';

export function readUseNameInUrl(rootYDoc: YDoc): boolean {
  return rootYDoc.getMap('meta').get(USE_NAME_IN_URL_KEY) === true;
}

export function setUseNameInUrl(rootYDoc: YDoc, on: boolean) {
  rootYDoc.getMap('meta').set(USE_NAME_IN_URL_KEY, on);
}

export function nameInUrlSetting$(rootYDoc: YDoc): Observable<boolean> {
  return yjsGetPath(rootYDoc.getMap('meta'), USE_NAME_IN_URL_KEY).pipe(
    switchMap(yjsObserve),
    map(value => value === true),
    distinctUntilChanged()
  );
}

/** The address with the workspace part replaced by its name. */
export function addressWithWorkspaceName(pathname: string, slug: string) {
  const match = pathname.match(/^\/workspace\/[^/]+(\/.*)?$/);
  if (!match) return null;
  return `/workspace/${encodeURIComponent(slug)}${match[1] ?? ''}`;
}
