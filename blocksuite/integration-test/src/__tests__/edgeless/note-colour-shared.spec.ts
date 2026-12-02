import { DatabaseBlockDataSource } from '@blocksuite/affine/blocks/database';
import {
  insertNoteRefBlockCommand,
  type NoteRefBlockComponent,
} from '@blocksuite/affine/blocks/note-ref';
import {
  type DatabaseBlockModel,
  NoteDisplayMode,
  resolveColor,
} from '@blocksuite/affine/model';
import { ThemeProvider } from '@blocksuite/affine/shared/services';
import { createNoteForRow } from '@blocksuite/affine-block-database-note-property';
import { type Store, Text } from '@blocksuite/store';
import { effect } from '@preact/signals-core';
import { darkTheme, lightTheme } from '@toeverything/theme';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { addNote } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// F-23: a note has one colour, wherever it is shown. Changing it from any
// copy recolours every copy, and a Journal Todo row's highlight is its
// note's colour, on every journal page.

const yellow = {
  light: lightTheme.textHighlightYellow,
  dark: darkTheme.textHighlightYellow,
};

function swatch(css: string) {
  const probe = document.createElement('div');
  probe.style.backgroundColor = css;
  return probe.style.backgroundColor;
}

function secondDoc() {
  const store = collection
    .createDoc(`doc:other-${Math.random().toString(16).slice(2, 8)}`)
    .getStore();
  store.load(() => {
    const rootId = store.addBlock('affine:page', { title: new Text() });
    store.addBlock('affine:surface', {}, rootId);
  });
  return store;
}

function hiddenNote(store: Store) {
  return addNote(store, {
    xywh: '[0, 0, 400, 200]',
    displayMode: NoteDisplayMode.EdgelessOnly,
  });
}

async function insertRef(refBlockId: string, refDocId?: string) {
  const anchorNoteId = addNote(doc);
  const anchor = doc.getBlock(anchorNoteId)!.model.children[0]!;
  const [, result] = editor.std.command.exec(insertNoteRefBlockCommand, {
    refBlockId,
    ...(refDocId ? { refDocId } : {}),
    place: 'after',
    selectedModels: [anchor],
  });
  await wait(300);
  return document.querySelector(
    `affine-note-ref[data-block-id="${result.insertedNoteRefBlockId}"]`
  ) as NoteRefBlockComponent;
}

describe('a note has one colour wherever it is shown (F-23)', () => {
  beforeEach(async () => {
    const cleanup = await setupEditor('page');
    const before = document.documentElement.dataset.theme;
    document.documentElement.dataset.theme = 'light';
    return async () => {
      if (before === undefined) delete document.documentElement.dataset.theme;
      else document.documentElement.dataset.theme = before;
      await cleanup?.();
    };
  });

  test('changing the colour on one copy recolours the other copy on the page', async () => {
    const noteId = hiddenNote(doc);
    const a = await insertRef(noteId);
    const b = await insertRef(noteId);

    a.setNoteColor(yellow);
    await wait(200);

    expect(a.style.backgroundColor).toBe(swatch(yellow.light));
    expect(b.style.backgroundColor).toBe(swatch(yellow.light));
  });

  test('a copy of a note from another page follows a colour change too', async () => {
    const other = secondDoc();
    const noteId = hiddenNote(other);
    const here = await insertRef(noteId, other.id);

    // Changed elsewhere (e.g. on the note's own page).
    other.updateBlock(other.getModelById(noteId)!, {
      pageBackgroundOverride: yellow,
    });
    await wait(200);

    expect(here.style.backgroundColor).toBe(swatch(yellow.light));
  });

  test("a Journal Todo row's highlight is its note's colour, on every page", async () => {
    // The workspace-wide Journal Todo database lives in another doc.
    const dbDoc = secondDoc();
    const hostNoteId = dbDoc.addBlock('affine:note', {}, dbDoc.root!.id);
    const dbId = dbDoc.addBlock('affine:database', {}, hostNoteId);
    const source = new DatabaseBlockDataSource(
      dbDoc.getBlock(dbId)!.model as DatabaseBlockModel
    );
    const rowId = source.rowAddAsTodoList('end');
    dbDoc.updateBlock(dbDoc.getModelById(rowId)!, { text: new Text('Task') });
    createNoteForRow(editor.std, source, rowId);
    await wait(300);

    const theme = editor.std.get(ThemeProvider).app$.peek();
    const seen: (string | undefined)[] = [];
    const stop = effect(() => {
      seen.push(source.getResolvedNoteColor(editor.std, rowId));
    });
    try {
      const refEl = [...document.querySelectorAll('affine-note-ref')].at(
        -1
      ) as NoteRefBlockComponent;
      refEl.setNoteColor(yellow);
      await wait(200);

      expect(source.getResolvedNoteColor(editor.std, rowId)).toBe(
        resolveColor(yellow, theme)
      );
      expect(seen.at(-1)).toBe(resolveColor(yellow, theme));
    } finally {
      stop();
    }
  });
});
