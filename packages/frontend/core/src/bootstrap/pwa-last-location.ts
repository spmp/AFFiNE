/**
 * F-12: when iOS reclaims an installed PWA in the background, the next
 * launch starts at the manifest's start URL (`/?source=pwa`), so the app
 * opened the workspace home instead of the page in use. The page and the
 * position on it are saved whenever the app goes to the background, and a
 * launch at the start URL goes back there. Installed PWA only; a launch at
 * a specific page (a link) is left alone.
 *
 * The position is saved as the block at the top of the page viewport and
 * its offset, not a pixel scroll offset: pages load in pieces, so an offset
 * taken before everything is there would land in the wrong place.
 */

export const STORAGE_KEY = 'affine:pwa-last-location';

const VIEWPORT = '.affine-page-viewport';
const RESTORE_TIMEOUT_MS = 10_000;
/** After the first scroll back, keep correcting while content above loads. */
const SETTLE_MS = 1500;

export type Anchor = { blockId: string; offset: number };
type Saved = { path: string; anchor: Anchor | null };

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type LocationLike = Pick<Location, 'pathname' | 'search' | 'hash'>;

/** The first block reaching into the page viewport, and its offset. */
export function readAnchor(doc: Document): Anchor | null {
  const viewport = doc.querySelector<HTMLElement>(VIEWPORT);
  if (!viewport) return null;
  const top = viewport.getBoundingClientRect().top;
  for (const el of viewport.querySelectorAll<HTMLElement>('[data-block-id]')) {
    const rect = el.getBoundingClientRect();
    if (rect.bottom > top) {
      const blockId = el.dataset.blockId ?? el.dataset.blockId;
      if (!blockId) continue;
      return { blockId, offset: rect.top - top };
    }
  }
  return null;
}

export function saveLastLocation({
  storage,
  location,
  document: doc,
}: {
  storage: StorageLike;
  location: LocationLike;
  document: Document;
}) {
  // Only pages inside a workspace: the root and sign-in pages redirect.
  if (!location.pathname.startsWith('/workspace/')) return;
  const saved: Saved = {
    path: location.pathname + location.search + location.hash,
    anchor: readAnchor(doc),
  };
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // Storage full or blocked: nothing to restore next time.
  }
}

/**
 * Before the router is created: on a PWA launch at the start URL, puts the
 * saved page in the address. Returns the saved anchor to scroll back to.
 */
export function restoreLastLocation({
  isPwa,
  storage,
  location,
  history,
}: {
  isPwa: boolean;
  storage: StorageLike;
  location: LocationLike;
  history: Pick<History, 'replaceState'>;
}): Anchor | null {
  if (!isPwa || location.pathname !== '/') return null;
  let saved: Saved | null = null;
  try {
    saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null') as Saved | null;
  } catch {
    return null;
  }
  if (!saved || typeof saved.path !== 'string') return null;
  if (!saved.path.startsWith('/workspace/')) return null;
  history.replaceState(null, '', saved.path);
  return saved.anchor ?? null;
}

/** Scrolls the page viewport so the anchor block is back at its offset. */
export function scrollToAnchor(doc: Document, anchor: Anchor): boolean {
  const viewport = doc.querySelector<HTMLElement>(VIEWPORT);
  const el = viewport?.querySelector<HTMLElement>(
    `[data-block-id="${CSS.escape(anchor.blockId)}"]`
  );
  if (!viewport || !el) return false;
  const now =
    el.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
  viewport.scrollTop += now - anchor.offset;
  return true;
}

/**
 * Call once at startup, before the app (and its router) is created: restores
 * the last page on a PWA launch, scrolls back once that page has loaded,
 * and saves the page and position whenever the app goes to the background.
 */
export function setupPwaLastLocation(isPwa: boolean) {
  if (!isPwa) return;
  const anchor = restoreLastLocation({
    isPwa,
    storage: localStorage,
    location: window.location,
    history: window.history,
  });

  if (anchor) {
    // The page loads after the router starts; try until the block is there,
    // then keep it in place briefly while content above it loads. Any touch,
    // wheel or key from the user ends it.
    const started = Date.now();
    let placedAt = 0;
    const stop = () => {
      clearInterval(timer);
      for (const type of ['touchstart', 'wheel', 'keydown'] as const) {
        window.removeEventListener(type, stop, true);
      }
    };
    const timer = setInterval(() => {
      const now = Date.now();
      if (scrollToAnchor(document, anchor) && !placedAt) placedAt = now;
      if (
        (placedAt && now - placedAt > SETTLE_MS) ||
        now - started > RESTORE_TIMEOUT_MS
      ) {
        stop();
      }
    }, 200);
    for (const type of ['touchstart', 'wheel', 'keydown'] as const) {
      window.addEventListener(type, stop, { capture: true, passive: true });
    }
  }

  const save = () =>
    saveLastLocation({
      storage: localStorage,
      location: window.location,
      document,
    });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') save();
  });
  window.addEventListener('pagehide', save);
}
