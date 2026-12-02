import { insertNoteRefBlockCommand } from '@blocksuite/affine/blocks/note-ref';
import { NoteDisplayMode } from '@blocksuite/affine/model';
import { type BlockModel, Text } from '@blocksuite/store';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { addNote } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// F-32 / F-13: a database or a note (reference) can't be left with the
// keyboard when nothing editable follows it, so one always has a line you
// can type in after it.

const flavours = (note: BlockModel) =>
  note.children.map(c =>
    c.flavour === 'affine:paragraph' && c.text?.length === 0
      ? 'empty-paragraph'
      : c.flavour
  );

describe('a line to type in always follows a database or note (F-32)', () => {
  beforeEach(async () => {
    const cleanup = await setupEditor('page');
    return cleanup;
  });

  function pageNote() {
    const noteId = addNote(doc);
    const note = doc.getModelById(noteId)!;
    doc.updateBlock(note.children[0]!, { text: new Text('Intro') });
    return note;
  }

  function insertNoteRef(after: BlockModel) {
    const canonicalId = addNote(doc, {
      xywh: '[0, 0, 400, 200]',
      displayMode: NoteDisplayMode.EdgelessOnly,
    });
    const [success] = editor.std.command.exec(insertNoteRefBlockCommand, {
      refBlockId: canonicalId,
      place: 'after',
      selectedModels: [after],
    });
    expect(success).toBeTruthy();
  }

  test('a database added last gets an empty paragraph after it', async () => {
    const note = pageNote();
    doc.addBlock('affine:database', {}, note.id);
    await wait(200);
    expect(flavours(note)).toEqual([
      'affine:paragraph',
      'affine:database',
      'empty-paragraph',
    ]);
  });

  test('two databases in a row get a paragraph between them', async () => {
    const note = pageNote();
    doc.addBlock('affine:database', {}, note.id);
    doc.addBlock('affine:database', {}, note.id);
    await wait(200);
    expect(flavours(note)).toEqual([
      'affine:paragraph',
      'affine:database',
      'empty-paragraph',
      'affine:database',
      'empty-paragraph',
    ]);
  });

  test('a note reference added last, or before a database, gets a paragraph after it', async () => {
    const note = pageNote();
    insertNoteRef(note.children[0]!);
    await wait(200);
    expect(flavours(note)).toEqual([
      'affine:paragraph',
      'affine:note-ref',
      'empty-paragraph',
    ]);

    // Deleting that paragraph brings it back.
    doc.deleteBlock(note.children[2]!);
    await wait(200);
    expect(flavours(note)).toEqual([
      'affine:paragraph',
      'affine:note-ref',
      'empty-paragraph',
    ]);
  });

  test('a paragraph or list item already after it is left alone', async () => {
    const note = pageNote();
    doc.addBlock('affine:database', {}, note.id);
    doc.addBlock(
      'affine:list',
      { type: 'bulleted', text: new Text('Next') },
      note.id
    );
    await wait(200);
    expect(flavours(note)).toEqual([
      'affine:paragraph',
      'affine:database',
      'affine:list',
    ]);
  });
});
