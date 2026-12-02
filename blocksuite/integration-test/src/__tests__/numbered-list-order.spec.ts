import type { ListBlockModel } from '@blocksuite/affine/model';
import { Text } from '@blocksuite/store';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from './utils/common.js';
import { addNote } from './utils/edgeless.js';
import { setupEditor } from './utils/setup.js';

// F-28 / F-29: a numbered list's numbers are stored on each item (`order`)
// and must stay 1, 2, 3... after items are moved, removed or inserted
// (drag, cut and paste all come down to these).

describe('numbered list numbers follow reordering (F-28, F-29)', () => {
  beforeEach(async () => {
    const cleanup = await setupEditor('page');
    return cleanup;
  });

  function numberedList(count: number) {
    const noteId = addNote(doc);
    const note = doc.getModelById(noteId)!;
    doc.deleteBlock(note.children[0]!);
    const ids = Array.from({ length: count }, (_, i) =>
      doc.addBlock(
        'affine:list',
        { type: 'numbered', text: new Text(`Item ${i + 1}`) },
        noteId
      )
    );
    return { note, ids };
  }

  const orders = (ids: string[]) =>
    ids.map(id => (doc.getModelById(id) as ListBlockModel).props.order);
  const inPageOrder = (note: { children: { id: string }[] }) =>
    note.children.map(c => c.id);

  test('moving the first item to the end renumbers the list', async () => {
    const { note, ids } = numberedList(3);
    await wait(100);
    expect(orders(ids)).toEqual([1, 2, 3]);

    doc.moveBlocks([doc.getModelById(ids[0]!)!], note);
    await wait(100);
    expect(orders(inPageOrder(note))).toEqual([1, 2, 3]);
  });

  test('removing the first item (cut) renumbers the rest from 1', async () => {
    const { note, ids } = numberedList(3);
    await wait(100);

    doc.deleteBlock(doc.getModelById(ids[0]!)!);
    await wait(100);
    expect(orders(inPageOrder(note))).toEqual([1, 2]);
  });

  test('an item inserted with a stale number (paste) is renumbered', async () => {
    const { note } = numberedList(3);
    await wait(100);

    doc.addBlock(
      'affine:list',
      { type: 'numbered', order: 7, text: new Text('Pasted') },
      note.id,
      0
    );
    await wait(100);
    expect(orders(inPageOrder(note))).toEqual([1, 2, 3, 4]);
  });
});
