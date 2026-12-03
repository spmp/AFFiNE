import { insertNoteRefBlockCommand } from '@blocksuite/affine/blocks/note-ref';
import { NoteDisplayMode } from '@blocksuite/affine/model';
import { Text } from '@blocksuite/store';
import { userEvent } from '@vitest/browser/context';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { addNote } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// A note shown twice on a page is two editors for the same blocks. Putting
// the caret in one copy must not scroll the page to the other copy (seen
// live: clicking into a note jumped the page thousands of pixels).

describe('a note shown twice: the caret in one copy keeps the page there', () => {
  beforeEach(async () => {
    const cleanup = await setupEditor('page');
    return cleanup;
  });

  test('clicking into the first copy does not scroll to the second', async () => {
    const canonicalId = addNote(doc, {
      xywh: '[0, 0, 400, 200]',
      displayMode: NoteDisplayMode.EdgelessOnly,
    });
    const lineId = doc.getModelById(canonicalId)!.children[0]!.id;
    doc.updateBlock(doc.getModelById(lineId)!, {
      text: new Text('Shared line'),
    });

    const noteId = addNote(doc);
    const first = doc.getModelById(noteId)!.children[0]!;
    doc.updateBlock(first, { text: new Text('Top') });
    const insertAfter = (model: typeof first) =>
      editor.std.command.exec(insertNoteRefBlockCommand, {
        refBlockId: canonicalId,
        place: 'after',
        selectedModels: [model],
      });
    insertAfter(first);
    // Far apart: lots of lines between the two copies.
    let lastId = '';
    for (let i = 0; i < 60; i++) {
      lastId = doc.addBlock(
        'affine:paragraph',
        { text: new Text(`Filler ${i}`) },
        noteId
      );
    }
    insertAfter(doc.getModelById(lastId)!);
    await wait(500);

    const viewport = document.querySelector<HTMLElement>(
      '.affine-page-viewport'
    )!;
    viewport.style.height = '400px';
    viewport.style.overflowY = 'auto';
    viewport.scrollTop = 0;
    await wait(100);

    const copies = [
      ...document.querySelectorAll<HTMLElement>(
        `[data-block-id="${lineId}"] .inline-editor`
      ),
    ];
    expect(copies.length).toBe(2);
    const before = copies[0]!.getBoundingClientRect();
    expect(before.top).toBeLessThan(400);

    await userEvent.click(copies[0]!);
    await wait(300);

    expect(viewport.scrollTop).toBeLessThan(200);
  });
});
