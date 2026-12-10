import { insertNoteRefBlockCommand } from '@blocksuite/affine/blocks/note-ref';
import { NoteDisplayMode } from '@blocksuite/affine/model';
import type { BlockComponent } from '@blocksuite/std';
import { Text } from '@blocksuite/store';
import { userEvent } from '@vitest/browser/context';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { addNote } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// F-46 (prod, 2026-12-09): Enter at the end of a line inside a same-doc
// note-ref made the new paragraph and selected it, but the caret stayed
// in the old line, so the next key typed there.
describe('Enter inside a same-doc note-ref', () => {
  beforeEach(async () => {
    const cleanup = await setupEditor('page');
    return cleanup;
  });

  async function setup(withFrameEmbed: boolean, firstLine: string) {
    const noteId = addNote(doc, {
      xywh: '[0, 0, 400, 300]',
      displayMode: NoteDisplayMode.EdgelessOnly,
    });
    const paragraph = doc.getBlock(noteId)!.model.children[0]!;
    doc.updateBlock(paragraph, { text: new Text(firstLine) });
    if (withFrameEmbed) {
      // As on the prod page: a frame embed after the line, whose preview
      // draws this same note again.
      const surfaceId = doc.getModelsByFlavour('affine:surface')[0]!.id;
      const frameId = doc.addBlock(
        'affine:frame',
        { xywh: '[-50, -50, 600, 500]' },
        surfaceId
      );
      doc.addBlock(
        'affine:surface-ref',
        { reference: frameId, refFlavour: 'affine:frame' },
        noteId
      );
    }

    const anchorNoteId = addNote(doc);
    const anchor = doc.getBlock(anchorNoteId)!.model.children[0]!;
    const [ok] = editor.std.command.exec(insertNoteRefBlockCommand, {
      refBlockId: noteId,
      place: 'after',
      selectedModels: [anchor],
    });
    expect(ok).toBe(true);
    await wait(300);
    return { noteId, paragraphId: paragraph.id };
  }

  // Both failing Enters on prod were in a paragraph holding a soft line
  // break (Shift+Enter, or F-18's stray `\n`).
  test.each([
    [false, 'first line'],
    [true, 'first line'],
    [false, 'first\nline'],
    [true, 'first\nline'],
  ])(
    'the next key goes into the new paragraph (frame embed: %s, text: %j)',
    async (withFrameEmbed, firstLine) => {
      const { noteId, paragraphId } = await setup(withFrameEmbed, firstLine);
      const own = document.querySelector<BlockComponent>(
        `affine-note-ref [data-block-id="${paragraphId}"]`
      )!;
      expect(own).toBeTruthy();

      const lines = own.querySelectorAll('v-line');
      await userEvent.click(lines[lines.length - 1]);
      await wait();
      await userEvent.keyboard('{End}{Enter}');
      await wait(300);
      await userEvent.keyboard('c');
      await wait();

      const texts = doc
        .getBlock(noteId)!
        .model.children.filter(c => c.flavour === 'affine:paragraph')
        .map(c => c.text?.toString());
      expect(texts.slice(0, 2)).toEqual([firstLine, 'c']);
    }
  );
});
