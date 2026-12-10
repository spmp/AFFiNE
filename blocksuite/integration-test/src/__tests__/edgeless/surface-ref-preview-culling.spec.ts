import { NoteDisplayMode } from '@blocksuite/affine/model';
import { Text } from '@blocksuite/store';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { addNote } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// A frame embed (surface-ref) previews one frame, but its preview rendered
// the doc's whole tree: every note on the board got live components in
// every embed, re-rendered on each keystroke anywhere in it (prod, Heating
// page: three frame embeds, ~7 copies of every block, ~1 s per key).
describe('frame embed preview', () => {
  beforeEach(async () => {
    const cleanup = await setupEditor('page');
    return cleanup;
  });

  function noteWithText(xywh: string, text: string) {
    const noteId = addNote(doc, {
      xywh,
      displayMode: NoteDisplayMode.EdgelessOnly,
    });
    const paragraph = doc.getBlock(noteId)!.model.children[0]!;
    doc.updateBlock(paragraph, { text: new Text(text) });
    return { noteId, paragraphId: paragraph.id };
  }

  async function setup() {
    const inside = noteWithText('[100, 100, 300, 100]', 'inside the frame');
    const outside = noteWithText('[3000, 0, 300, 100]', 'far from the frame');

    const surfaceId = doc.getModelsByFlavour('affine:surface')[0]!.id;
    const frameId = doc.addBlock(
      'affine:frame',
      { xywh: '[0, 0, 800, 500]' },
      surfaceId
    );

    const pageNoteId = addNote(doc);
    const surfaceRefId = doc.addBlock(
      'affine:surface-ref',
      { reference: frameId, refFlavour: 'affine:frame' },
      pageNoteId
    );
    await wait(500);

    const embed = document.querySelector(
      `affine-surface-ref[data-block-id="${surfaceRefId}"]`
    )!;
    expect(embed).toBeTruthy();
    return { inside, outside, embed, frameId };
  }

  test('draws the notes inside its frame', async () => {
    const { inside, embed } = await setup();
    expect(
      embed.querySelector(`[data-block-id="${inside.paragraphId}"]`)
    ).toBeTruthy();
  });

  test('renders no blocks of notes outside its frame', async () => {
    const { outside, embed } = await setup();
    expect(
      embed.querySelector(`[data-block-id="${outside.noteId}"]`)
    ).toBeNull();
    expect(
      embed.querySelector(`[data-block-id="${outside.paragraphId}"]`)
    ).toBeNull();
  });

  test('a note moved into the frame appears in the preview', async () => {
    const { outside, embed } = await setup();
    doc.updateBlock(doc.getModelById(outside.noteId)!, {
      xywh: '[100, 300, 300, 100]',
    });
    await wait(500);
    expect(
      embed.querySelector(`[data-block-id="${outside.paragraphId}"]`)
    ).toBeTruthy();
  });
});
