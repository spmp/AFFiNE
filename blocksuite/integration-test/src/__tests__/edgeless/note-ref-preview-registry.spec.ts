import { insertNoteRefBlockCommand } from '@blocksuite/affine/blocks/note-ref';
import { NoteDisplayMode } from '@blocksuite/affine/model';
import type { BlockComponent } from '@blocksuite/std';
import { Text } from '@blocksuite/store';
import { userEvent } from '@vitest/browser/context';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { addNote } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// F-45 (prod, 2026-12-09): a note shown through a same-doc note-ref also
// holds a frame embed (surface-ref) whose preview draws that same note
// again, read-only, in its own editor host. Clicking into the reference
// re-registered every block under it, preview copies included, into the
// page editor's view registry; typing then synced the caret to the
// read-only copy (the page jumped there and keys were lost).
describe('note-ref whose note embeds a frame drawing the same note', () => {
  beforeEach(async () => {
    const cleanup = await setupEditor('page');
    return cleanup;
  });

  async function setup() {
    // Shown only through the reference, as on the prod page.
    const noteId = addNote(doc, {
      xywh: '[0, 0, 400, 300]',
      displayMode: NoteDisplayMode.EdgelessOnly,
    });
    const paragraph = doc.getBlock(noteId)!.model.children[0]!;
    doc.updateBlock(paragraph, { text: new Text('some i/o:') });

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

    const anchorNoteId = addNote(doc);
    const anchor = doc.getBlock(anchorNoteId)!.model.children[0]!;
    const [ok] = editor.std.command.exec(insertNoteRefBlockCommand, {
      refBlockId: noteId,
      place: 'after',
      selectedModels: [anchor],
    });
    expect(ok).toBe(true);
    await wait(500);
    return paragraph.id;
  }

  function copies(id: string) {
    return [
      ...document.querySelectorAll<BlockComponent>(`[data-block-id="${id}"]`),
    ];
  }

  function ownCopy(id: string) {
    const own = copies(id).filter(el => el.std === editor.std);
    expect(own.length).toBe(1);
    expect(own[0].closest('affine-note-ref')).toBeTruthy();
    return own[0];
  }

  test('the preview really draws a second copy of the paragraph', async () => {
    const id = await setup();
    const preview = copies(id).filter(el => el.std !== editor.std);
    expect(preview.length).toBeGreaterThan(0);
  });

  test('clicking into the reference keeps the page registry on its own copy', async () => {
    const id = await setup();
    const own = ownCopy(id);

    await userEvent.click(own.querySelector('v-line')!);
    await wait();

    expect(editor.std.view.getBlock(id)).toBe(own);
  });

  // The preview's frames and edgeless notes have no page copy to take
  // their place again; once registered they stayed, disconnected, with an
  // update that never runs, so the host's updateComplete never resolved
  // and neither range sync ran again (caret left behind after Enter, Tab
  // indenting the line above).
  test('after the click the page editor still finishes updating', async () => {
    const id = await setup();
    const own = ownCopy(id);

    await userEvent.click(own.querySelector('v-line')!);
    await wait();

    const foreign = [...editor.std.store.getAllModels()]
      .map(m => editor.std.view.getBlock(m.id))
      .filter(el => el && el.std !== editor.std);
    expect(foreign).toEqual([]);

    const done = await Promise.race([
      editor.host!.updateComplete.then(() => 'resolved'),
      wait(1000).then(() => 'timeout'),
    ]);
    expect(done).toBe('resolved');
  });

  test('typing after the click lands every key in the paragraph', async () => {
    const id = await setup();
    const own = ownCopy(id);

    await userEvent.click(own.querySelector('v-line')!);
    await wait();
    await userEvent.keyboard('{End}xyz');
    await wait();

    expect(doc.getBlock(id)!.model.text!.toString()).toBe('some i/o:xyz');
  });
});
