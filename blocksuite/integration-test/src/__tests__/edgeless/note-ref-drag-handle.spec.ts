import type { NoteRefBlockComponent } from '@blocksuite/affine/blocks/note-ref';
import { insertNoteRefBlockCommand } from '@blocksuite/affine/blocks/note-ref';
import { NoteDisplayMode } from '@blocksuite/affine/model';
import { DocModeProvider } from '@blocksuite/affine/shared/services';
import { type Store, Text } from '@blocksuite/store';
import { userEvent } from '@vitest/browser/context';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { addNote } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// F-30: blocks inside a referenced note get their own drag handle on hover,
// list items included, like the same blocks directly on the page. A
// same-doc reference renders its blocks in the page's own std, and the
// handle used to pick the whole reference, so it stayed on the note's first
// line wherever the pointer was.

type DragHandleWidget = HTMLElement & {
  anchorBlockId: { peek(): string | null };
};

function fillNote(target: Store, noteId: string) {
  const paragraphId = target.getBlock(noteId)!.model.children[0]!.id;
  target.updateBlock(target.getModelById(paragraphId)!, {
    text: new Text('Paragraph in note'),
  });
  const bulletId = target.addBlock(
    'affine:list',
    { type: 'bulleted', text: new Text('Bullet in note') },
    noteId
  );
  const numberId = target.addBlock(
    'affine:list',
    { type: 'numbered', text: new Text('Number in note') },
    noteId
  );
  return { paragraphId, bulletId, numberId };
}

function addHiddenNote(target: Store) {
  return addNote(target, {
    xywh: '[0, 0, 400, 200]',
    displayMode: NoteDisplayMode.EdgelessOnly,
  });
}

/** Block ids that a visible drag handle is shown beside. */
function handlesBeside(el: Element) {
  const rect = el.getBoundingClientRect();
  return [
    ...document.querySelectorAll<DragHandleWidget>('affine-drag-handle-widget'),
  ].flatMap(widget => {
    const root = widget.shadowRoot ?? widget;
    const container = root.querySelector<HTMLElement>(
      '.affine-drag-handle-container'
    );
    const grabber = root.querySelector('.affine-drag-handle-grabber');
    if (!container || !grabber || container.style.display === 'none') {
      return [];
    }
    const g = grabber.getBoundingClientRect();
    const beside = g.height > 0 && g.top < rect.bottom && g.bottom > rect.top;
    const id = widget.anchorBlockId.peek();
    return beside && id ? [id] : [];
  });
}

async function hover(el: HTMLElement, y?: number) {
  const rect = el.getBoundingClientRect();
  await userEvent.hover(el, {
    position: { x: rect.width / 2, y: y ?? rect.height / 2 },
  } as never);
  await wait(200);
}

async function hoverBlock(scope: Element, id: string) {
  const block = scope.querySelector(`[data-block-id="${id}"]`) as HTMLElement;
  expect(block).toBeTruthy();
  await hover(block.querySelector('.inline-editor') as HTMLElement);
  return handlesBeside(block);
}

describe('drag handles inside a referenced note (F-30)', () => {
  beforeEach(async () => {
    const cleanup = await setupEditor('page');
    // The test editor's default DocModeProvider returns null; the app's
    // (patchDocModeService) returns the editor's mode, and the drag handle
    // only follows blocks in page mode.
    const proto = Object.getPrototypeOf(editor.std.get(DocModeProvider));
    const original = proto.getEditorMode;
    proto.getEditorMode = () => 'page';
    return async () => {
      proto.getEditorMode = original;
      await cleanup?.();
    };
  });

  async function insertRef(refBlockId: string, refDocId?: string) {
    const anchorNoteId = addNote(doc);
    const anchorModel = doc.getBlock(anchorNoteId)!.model.children[0]!;
    doc.updateBlock(anchorModel, { text: new Text('Page paragraph') });
    const [success, result] = editor.std.command.exec(
      insertNoteRefBlockCommand,
      {
        refBlockId,
        ...(refDocId ? { refDocId } : {}),
        place: 'after',
        selectedModels: [anchorModel],
      }
    );
    expect(success).toBeTruthy();
    await wait(500);
    const refEl = document.querySelector(
      `affine-note-ref[data-block-id="${result.insertedNoteRefBlockId}"]`
    ) as NoteRefBlockComponent;
    expect(refEl).toBeTruthy();
    return { anchorId: anchorModel.id, refEl };
  }

  test('same-doc reference: each block, list items included, gets its own handle', async () => {
    const ids = fillNote(doc, addHiddenNote(doc));
    const { anchorId, refEl } = await insertRef(
      doc.getModelById(ids.paragraphId)!.parent!.id
    );

    expect(await hoverBlock(document, anchorId)).toEqual([anchorId]);
    expect(await hoverBlock(refEl, ids.paragraphId)).toEqual([ids.paragraphId]);
    expect(await hoverBlock(refEl, ids.bulletId)).toEqual([ids.bulletId]);
    expect(await hoverBlock(refEl, ids.numberId)).toEqual([ids.numberId]);
  });

  test("same-doc reference: the reference's own padding still gives the handle for the whole note", async () => {
    const ids = fillNote(doc, addHiddenNote(doc));
    const { refEl } = await insertRef(
      doc.getModelById(ids.paragraphId)!.parent!.id
    );

    const first = refEl
      .querySelector(`[data-block-id="${ids.paragraphId}"]`)!
      .getBoundingClientRect();
    const padding = first.top - refEl.getBoundingClientRect().top;
    expect(padding).toBeGreaterThan(4);
    await hover(refEl, padding / 2);
    const handles = handlesBeside(refEl);
    expect(handles).toEqual([refEl.model.id]);
  });

  test('cross-doc reference: each block, list items included, gets its own handle', async () => {
    const secondDoc = collection
      .createDoc(`doc:second-${Math.random().toString(16).slice(2, 8)}`)
      .getStore();
    secondDoc.load(() => {
      const rootId = secondDoc.addBlock('affine:page', { title: new Text() });
      secondDoc.addBlock('affine:surface', {}, rootId);
    });
    const ids = fillNote(secondDoc, addHiddenNote(secondDoc));
    const { refEl } = await insertRef(
      secondDoc.getModelById(ids.paragraphId)!.parent!.id,
      secondDoc.id
    );

    expect(await hoverBlock(refEl, ids.paragraphId)).toEqual([ids.paragraphId]);
    expect(await hoverBlock(refEl, ids.bulletId)).toEqual([ids.bulletId]);
    expect(await hoverBlock(refEl, ids.numberId)).toEqual([ids.numberId]);
  });
});
