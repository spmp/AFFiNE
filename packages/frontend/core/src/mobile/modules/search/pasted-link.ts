import { resolveRouteLinkMeta } from '@affine/core/modules/navigation';

/**
 * F-37: iOS opens a link tapped in another app in Safari, never in the
 * installed PWA, so a link can be pasted into mobile search instead.
 *
 * The PWA belongs to one server (its own origin): a link to a page there
 * opens in the app; a link to a page on another AFFiNE server (e.g. a
 * second, dev instance) can only be offered to the browser.
 */
export type PastedLink =
  | {
      kind: 'page';
      workspaceId: string;
      docId: string;
      /** Full in-app path, for a page in another workspace. */
      path: string;
      /** Query and hash (block, mode), for a page in this workspace. */
      search: string;
    }
  | { kind: 'other-server'; url: string; host: string };

const PAGE_PATH = /^\/workspace\/[^/]+\/[^/]+/;

export function resolvePastedLink(
  query: string,
  origin: string = location.origin
): PastedLink | null {
  let url: URL;
  try {
    url = new URL(query.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (!PAGE_PATH.test(url.pathname)) return null;

  const search = url.search + url.hash;
  if (url.origin !== origin) {
    return { kind: 'other-server', url: url.href, host: url.host };
  }
  const meta = resolveRouteLinkMeta(url.href, origin);
  if (!meta || meta.moduleName !== 'doc') return null;
  return {
    kind: 'page',
    workspaceId: meta.workspaceId,
    docId: meta.docId,
    path: url.pathname + search,
    search,
  };
}
