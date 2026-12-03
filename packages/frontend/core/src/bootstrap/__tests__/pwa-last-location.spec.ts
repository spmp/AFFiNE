/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  readAnchor,
  restoreLastLocation,
  saveLastLocation,
  scrollToAnchor,
  STORAGE_KEY,
} from '../pwa-last-location';

// F-12: when iOS reclaims the PWA, the next launch starts at the manifest's
// start URL. The page and position are saved when the app goes to the
// background and restored on launch (installed PWA only, always).

function storage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

function page(blocks: { id: string; top: number; bottom: number }[]) {
  document.body.innerHTML = `<div class="affine-page-viewport">${blocks
    .map(b => `<div data-block-id="${b.id}"></div>`)
    .join('')}</div>`;
  const viewport = document.querySelector<HTMLElement>(
    '.affine-page-viewport'
  )!;
  viewport.getBoundingClientRect = () =>
    ({ top: 100, bottom: 800, left: 0, right: 400 }) as DOMRect;
  for (const b of blocks) {
    const el = viewport.querySelector<HTMLElement>(
      `[data-block-id="${b.id}"]`
    )!;
    el.getBoundingClientRect = () =>
      ({ top: b.top, bottom: b.bottom, left: 0, right: 400 }) as DOMRect;
  }
  return viewport;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('PWA: restore the last page and position after a relaunch (F-12)', () => {
  it('the anchor is the first block reaching into the viewport, with its offset', () => {
    page([
      { id: 'a', top: -200, bottom: 50 },
      { id: 'b', top: 60, bottom: 130 },
      { id: 'c', top: 130, bottom: 160 },
    ]);
    expect(readAnchor(document)).toEqual({ blockId: 'b', offset: -40 });
  });

  it('saves the page and anchor; restores them on a launch at the start URL', () => {
    const store = storage();
    page([{ id: 'b', top: 160, bottom: 200 }]);
    saveLastLocation({
      storage: store,
      location: { pathname: '/workspace/w/doc-1', search: '', hash: '' },
      document,
    });
    expect(JSON.parse(store.getItem(STORAGE_KEY)!)).toEqual({
      path: '/workspace/w/doc-1',
      anchor: { blockId: 'b', offset: 60 },
    });

    const replaceState = vi.fn();
    const anchor = restoreLastLocation({
      isPwa: true,
      storage: store,
      location: { pathname: '/', search: '?source=pwa', hash: '' },
      history: { replaceState },
    });
    expect(replaceState).toHaveBeenCalledWith(null, '', '/workspace/w/doc-1');
    expect(anchor).toEqual({ blockId: 'b', offset: 60 });
  });

  it('does nothing outside the installed PWA, or when launched at a page (a link)', () => {
    const store = storage();
    store.setItem(
      STORAGE_KEY,
      JSON.stringify({ path: '/workspace/w/doc-1', anchor: null })
    );
    const replaceState = vi.fn();
    expect(
      restoreLastLocation({
        isPwa: false,
        storage: store,
        location: { pathname: '/', search: '', hash: '' },
        history: { replaceState },
      })
    ).toBeNull();
    expect(
      restoreLastLocation({
        isPwa: true,
        storage: store,
        location: { pathname: '/workspace/w/other', search: '', hash: '' },
        history: { replaceState },
      })
    ).toBeNull();
    expect(replaceState).not.toHaveBeenCalled();
  });

  it('only saves pages inside a workspace', () => {
    const store = storage();
    saveLastLocation({
      storage: store,
      location: { pathname: '/', search: '', hash: '' },
      document,
    });
    expect(store.getItem(STORAGE_KEY)).toBeNull();
  });

  it('scrolls the viewport so the anchor block is back at its offset once it is there', () => {
    const viewport = page([{ id: 'b', top: 900, bottom: 940 }]);
    viewport.scrollTop = 0;
    expect(scrollToAnchor(document, { blockId: 'b', offset: 60 })).toBe(true);
    // block top 900, viewport top 100: 800 below the top; wanted 60.
    expect(viewport.scrollTop).toBe(740);
    expect(scrollToAnchor(document, { blockId: 'missing', offset: 0 })).toBe(
      false
    );
  });
});
