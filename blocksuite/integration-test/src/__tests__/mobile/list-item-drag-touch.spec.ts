import type { ListBlockModel } from '@blocksuite/affine/model';
import { IS_MOBILE } from '@blocksuite/global/env';
import { Text } from '@blocksuite/store';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { addNote } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';
import {
  registerStubVirtualKeyboardProviderForAllScopes,
  unregisterStubVirtualKeyboardProviderForAllScopes,
} from './utils.js';

// F-43: on mobile, bulleted, numbered and to-do items can be dragged, the
// way Journal Todo rows are: a handle in each item's own gutter, dragged by
// touch.

describe('mobile: list items have a drag handle and move by touch', () => {
  beforeEach(async () => {
    registerStubVirtualKeyboardProviderForAllScopes();
    const cleanup = await setupEditor('page');
    return async () => {
      await cleanup?.();
      unregisterStubVirtualKeyboardProviderForAllScopes();
    };
  });

  function list(types: string[]) {
    const noteId = addNote(doc);
    const note = doc.getModelById(noteId)!;
    doc.deleteBlock(note.children[0]!);
    const ids = types.map((type, i) =>
      doc.addBlock(
        'affine:list',
        { type, text: new Text(['One', 'Two', 'Three'][i]) },
        noteId
      )
    );
    return { note, ids };
  }

  const handleOf = (id: string) =>
    document.querySelector<HTMLElement>(
      `[data-block-id="${id}"] .affine-list-mobile-drag-handle`
    );

  test('every bulleted, numbered and to-do item has a visible handle', async () => {
    expect(IS_MOBILE).toBe(true);
    const { ids } = list(['bulleted', 'numbered', 'todo']);
    await wait(200);
    for (const id of ids) {
      const handle = handleOf(id);
      expect(handle).toBeTruthy();
      expect(getComputedStyle(handle!).visibility).toBe('visible');
      expect(handle!.getBoundingClientRect().width).toBeGreaterThanOrEqual(12);
    }
  });

  test('dragging an item by its handle moves it; the list renumbers', async () => {
    const { note, ids } = list(['numbered', 'numbered', 'numbered']);
    await wait(200);

    const handle = handleOf(ids[0]!)!;
    const h = handle.getBoundingClientRect();
    const last = document
      .querySelector(`[data-block-id="${ids[2]!}"]`)!
      .getBoundingClientRect();
    const touch = (target: EventTarget, type: string, x: number, y: number) =>
      target.dispatchEvent(
        new PointerEvent(type, {
          clientX: x,
          clientY: y,
          bubbles: true,
          composed: true,
          cancelable: true,
          pointerId: 7,
          isPrimary: true,
          pointerType: 'touch',
          button: 0,
          buttons: 1,
        })
      );
    // A touch's moves go to the element it started on (implicit capture).
    const x0 = h.left + h.width / 2;
    const y0 = h.top + h.height / 2;
    const x = last.left + 2;
    touch(handle, 'pointerdown', x0, y0);
    await wait(20);
    touch(handle, 'pointermove', x0, y0 + 10);
    await wait(20);
    touch(handle, 'pointermove', x, last.top + last.height / 2);
    await wait(20);
    touch(handle, 'pointermove', x, last.bottom - 2);
    await wait(20);
    touch(handle, 'pointerup', x, last.bottom - 2);
    await wait(300);

    expect(note.children.map(c => c.text?.toString())).toEqual([
      'Two',
      'Three',
      'One',
    ]);
    expect(note.children.map(c => (c as ListBlockModel).props.order)).toEqual([
      1, 2, 3,
    ]);
  });

  test('content scrolling under a still finger (momentum) moves the drop place with it', async () => {
    const noteId = addNote(doc);
    const note = doc.getModelById(noteId)!;
    doc.deleteBlock(note.children[0]!);
    const ids = Array.from({ length: 60 }, (_, i) =>
      doc.addBlock(
        'affine:list',
        { type: 'numbered', text: new Text(`Item ${i + 1}`) },
        noteId
      )
    );
    await wait(300);
    const viewport = document.querySelector<HTMLElement>(
      '.affine-page-viewport'
    )!;
    // As in the app: the page viewport is the scroll container.
    viewport.style.height = '500px';
    viewport.style.overflowY = 'auto';
    await wait(100);
    expect(viewport.scrollHeight).toBeGreaterThan(viewport.clientHeight + 200);

    const handle = handleOf(ids[0]!)!;
    const h = handle.getBoundingClientRect();
    const touch = (type: string, x: number, y: number) =>
      handle.dispatchEvent(
        new PointerEvent(type, {
          clientX: x,
          clientY: y,
          bubbles: true,
          composed: true,
          cancelable: true,
          pointerId: 9,
          isPrimary: true,
          pointerType: 'touch',
          button: 0,
          buttons: 1,
        })
      );
    const x0 = h.left + h.width / 2;
    const y0 = h.top + h.height / 2;
    const target = document
      .querySelector(`[data-block-id="${ids[10]!}"]`)!
      .getBoundingClientRect();
    const x = target.left + 2;
    const y = target.bottom - 2;
    touch('pointerdown', x0, y0);
    await wait(20);
    touch('pointermove', x0, y0 + 10);
    await wait(20);
    touch('pointermove', x, y);
    await wait(50);

    // The content keeps moving (momentum) while the finger stays put.
    viewport.scrollTop += 5 * target.height;
    viewport.dispatchEvent(new Event('scroll'));
    await wait(50);
    const under = document
      .elementFromPoint(x + 30, y)!
      .closest('[data-block-id]')!.dataset.blockId;
    expect(under).not.toBe(ids[10]);
    touch('pointerup', x, y);
    await wait(300);

    // Landed next to the item now under the finger, not by item 11.
    const texts = note.children.map(c => c.text?.toString());
    const moved = texts.indexOf('Item 1');
    const underText = doc.getModelById(under!)!.text!.toString();
    expect([texts[moved - 1], texts[moved + 1]]).toContain(underText);
  });
});
