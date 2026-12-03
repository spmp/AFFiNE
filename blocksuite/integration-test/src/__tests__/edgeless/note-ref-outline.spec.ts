import { insertNoteRefBlockCommand } from '@blocksuite/affine/blocks/note-ref';
import {
  getHeadingBlocksFromDoc,
  withOccurrenceKeys,
} from '@blocksuite/affine/fragments/outline';
import { NoteDisplayMode } from '@blocksuite/affine/model';
import { type Store, Text } from '@blocksuite/store';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { addNote } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// F-33: headings inside a note shown on the page (a note reference) are part
// of the page's table of contents, in place.

const pageModes = [NoteDisplayMode.DocAndEdgeless, NoteDisplayMode.DocOnly];

function heading(store: Store, noteId: string, type: string, text: string) {
  return store.addBlock(
    'affine:paragraph',
    { type, text: new Text(text) },
    noteId
  );
}

function hiddenNoteWithHeading(store: Store, text: string) {
  const noteId = addNote(store, {
    xywh: '[0, 0, 400, 200]',
    displayMode: NoteDisplayMode.EdgelessOnly,
  });
  heading(store, noteId, 'h2', text);
  return noteId;
}

describe('the table of contents includes headings inside notes (F-33)', () => {
  beforeEach(async () => {
    const cleanup = await setupEditor('page');
    return cleanup;
  });

  function pageWithRef(refBlockId: string, refDocId?: string) {
    const noteId = addNote(doc);
    const first = doc.getModelById(noteId)!.children[0]!;
    doc.updateBlock(first, { type: 'h1', text: new Text('Top') });
    const [success] = editor.std.command.exec(insertNoteRefBlockCommand, {
      refBlockId,
      ...(refDocId ? { refDocId } : {}),
      place: 'after',
      selectedModels: [first],
    });
    expect(success).toBeTruthy();
    heading(doc, noteId, 'h1', 'After');
  }

  const titles = () =>
    getHeadingBlocksFromDoc(doc, pageModes).map(b => b.text?.toString());

  test('a note on the same page: its headings appear where the note is', async () => {
    pageWithRef(hiddenNoteWithHeading(doc, 'Inside'));
    await wait(200);
    expect(titles()).toEqual(['Top', 'Inside', 'After']);
  });

  test('a note from another page: its headings appear too', async () => {
    const other = collection
      .createDoc(`doc:other-${Math.random().toString(16).slice(2, 8)}`)
      .getStore();
    other.load(() => {
      const rootId = other.addBlock('affine:page', { title: new Text() });
      other.addBlock('affine:surface', {}, rootId);
    });
    pageWithRef(hiddenNoteWithHeading(other, 'Elsewhere'), other.id);
    await wait(300);
    expect(titles()).toEqual(['Top', 'Elsewhere', 'After']);
  });

  test('the same note shown twice lists its headings twice, each finding its own copy', async () => {
    const noteId = hiddenNoteWithHeading(doc, 'Inside');
    pageWithRef(noteId);
    pageWithRef(noteId);
    await wait(300);
    expect(titles()).toEqual([
      'Top',
      'Inside',
      'After',
      'Top',
      'Inside',
      'After',
    ]);

    const inside = getHeadingBlocksFromDoc(doc, pageModes).filter(
      b => b.text?.toString() === 'Inside'
    );
    const keys = withOccurrenceKeys(inside).map(k => k.key);
    expect(keys).toEqual([inside[0]!.id, `${inside[0]!.id}#1`]);

    // The copies on the page, in page order: one inside each reference.
    const refs = [...document.querySelectorAll('affine-note-ref')];
    const copies = [
      ...editor.host!.querySelectorAll(`[data-block-id="${inside[0]!.id}"]`),
    ];
    expect(copies.length).toBe(2);
    expect(refs[0]!.contains(copies[0]!)).toBe(true);
    expect(refs[1]!.contains(copies[1]!)).toBe(true);
  });
});
