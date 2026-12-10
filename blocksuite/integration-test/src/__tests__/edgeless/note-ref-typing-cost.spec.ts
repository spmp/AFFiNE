import type { NoteRefBlockComponent } from '@blocksuite/affine/blocks/note-ref';
import { insertNoteRefBlockCommand } from '@blocksuite/affine/blocks/note-ref';
import { NoteDisplayMode } from '@blocksuite/affine/model';
import type { BlockComponent } from '@blocksuite/std';
import { RANGE_QUERY_EXCLUDE_ATTR } from '@blocksuite/std/inline';
import { Text } from '@blocksuite/store';
import { userEvent } from '@vitest/browser/context';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { addNote } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// Prod profile, Heating page (2026-12-10): typing inside a same-doc
// note-ref re-rendered the whole reference 100 ms after every keystroke
// (a doc-update debounce on top of its own reactive rendering), and
// rewrote the range-query exclusion attribute on every block it holds on
// every selection change and every DOM change.
describe('typing inside a same-doc note-ref', () => {
  beforeEach(async () => {
    const cleanup = await setupEditor('page');
    return cleanup;
  });

  async function setup() {
    const noteId = addNote(doc, {
      xywh: '[0, 0, 400, 300]',
      displayMode: NoteDisplayMode.EdgelessOnly,
    });
    const first = doc.getBlock(noteId)!.model.children[0]!;
    doc.updateBlock(first, { text: new Text('first line') });
    for (const text of ['second line', 'third line']) {
      doc.addBlock('affine:paragraph', { text: new Text(text) }, noteId);
    }

    const anchorNoteId = addNote(doc);
    const anchor = doc.getBlock(anchorNoteId)!.model.children[0]!;
    const [ok, result] = editor.std.command.exec(insertNoteRefBlockCommand, {
      refBlockId: noteId,
      place: 'after',
      selectedModels: [anchor],
    });
    expect(ok).toBe(true);
    await wait(300);

    const ref = document.querySelector<NoteRefBlockComponent>(
      `affine-note-ref[data-block-id="${result.insertedNoteRefBlockId}"]`
    )!;
    const paragraph = ref.querySelector<BlockComponent>(
      `[data-block-id="${first.id}"]`
    )!;
    await userEvent.click(paragraph.querySelector('v-line')!);
    await userEvent.keyboard('{End}');
    await wait(300);
    return ref;
  }

  test('does not re-render the reference', async () => {
    const ref = await setup();
    let updates = 0;
    const orig = ref.updated.bind(ref);
    ref.updated = (...args: Parameters<typeof orig>) => {
      updates++;
      return orig(...args);
    };

    await userEvent.keyboard('abc');
    await wait(400);

    expect(updates).toBe(0);
  });

  test('does not walk all its blocks again on every keystroke', async () => {
    const ref = await setup();
    let walks = 0;
    const orig = ref.querySelectorAll.bind(ref);
    ref.querySelectorAll = ((selector: string) => {
      if (selector === '[data-block-id]') walks++;
      return orig(selector);
    }) as typeof ref.querySelectorAll;

    await userEvent.keyboard('abc');
    await wait(400);

    expect(walks).toBe(0);
    // ...and the blocks inside still answer range queries.
    expect(ref.querySelector(`[${RANGE_QUERY_EXCLUDE_ATTR}]`)).toBeNull();
  });
});
