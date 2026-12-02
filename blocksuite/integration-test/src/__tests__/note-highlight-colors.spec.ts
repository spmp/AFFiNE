import {
  insertNoteRefBlockCommand,
  noteRefBackgroundColorAction,
  noteRefBackgroundColors,
} from '@blocksuite/affine/blocks/note-ref';
import { NoteDisplayMode } from '@blocksuite/affine/model';
import { NOTE_HIGHLIGHT_BACKGROUND_COLORS } from '@blocksuite/affine/shared/theme';
import { pickNoteColor } from '@blocksuite/affine-block-database-note-property';
import { darkTheme, lightTheme } from '@toeverything/theme';
import { render, type TemplateResult } from 'lit';
import { describe, expect, test } from 'vitest';

import { wait } from './utils/common.js';
import { addNote } from './utils/edgeless.js';
import { setupEditor } from './utils/setup.js';

// F-35: note background colours are the text highlight background colours,
// with separate light and dark values.

const highlight = (name: string) => ({
  light: lightTheme[`textHighlight${name}` as keyof typeof lightTheme],
  dark: darkTheme[`textHighlight${name}` as keyof typeof darkTheme],
});

const ORDER = [
  'Red',
  'Orange',
  'Yellow',
  'Green',
  'Teal',
  'Blue',
  'Purple',
  'Grey',
];

describe('note background colours come from the text highlight colours (F-35)', () => {
  test('the palette is the highlight menu background colours, light and dark', () => {
    expect(NOTE_HIGHLIGHT_BACKGROUND_COLORS).toEqual(
      ORDER.map(name => ({ name, color: highlight(name) }))
    );
    for (const { color } of NOTE_HIGHLIGHT_BACKGROUND_COLORS) {
      expect(color.light).not.toEqual(color.dark);
    }
  });

  test('the note toolbar offers None plus the highlight colours', () => {
    expect(noteRefBackgroundColors).toEqual([
      { name: 'None', value: undefined },
      ...ORDER.map(name => ({ name, value: highlight(name) })),
    ]);
  });

  test('Journal Todo picks an unused highlight colour for a new note', () => {
    const std = { store: { getBlocksByFlavour: () => [] } } as never;
    const source = (used: object[]) =>
      ({ getAllNoteColors: () => used }) as never;

    expect(pickNoteColor(std, source([]))).toEqual(highlight('Red'));
    expect(pickNoteColor(std, source([highlight('Red')]))).toEqual(
      highlight('Orange')
    );
    const all = ORDER.map(highlight);
    expect(pickNoteColor(std, source(all))).toEqual(highlight('Red'));
  });
});

describe('a note background follows light/dark mode (F-35)', () => {
  test('switching the theme recolours a note without touching it', async () => {
    const cleanup = await setupEditor('page');
    const root = document.documentElement;
    const before = root.dataset.theme;
    try {
      root.dataset.theme = 'light';
      const noteId = addNote(doc, {
        xywh: '[0, 0, 400, 200]',
        displayMode: NoteDisplayMode.EdgelessOnly,
      });
      const anchorNoteId = addNote(doc);
      const anchor = doc.getBlock(anchorNoteId)!.model.children[0]!;
      const [, result] = editor.std.command.exec(insertNoteRefBlockCommand, {
        refBlockId: noteId,
        place: 'after',
        selectedModels: [anchor],
      });
      const refModel = doc.getModelById(result.insertedNoteRefBlockId)!;
      doc.updateBlock(refModel, { backgroundOverride: highlight('Yellow') });
      await wait(300);
      const refEl = document.querySelector(
        `affine-note-ref[data-block-id="${refModel.id}"]`
      ) as HTMLElement;
      const swatch = (css: string) => {
        const probe = document.createElement('div');
        probe.style.backgroundColor = css;
        return probe.style.backgroundColor;
      };
      expect(refEl.style.backgroundColor).toBe(
        swatch(highlight('Yellow').light)
      );

      root.dataset.theme = 'dark';
      await wait(300);
      expect(refEl.style.backgroundColor).toBe(
        swatch(highlight('Yellow').dark)
      );
    } finally {
      if (before === undefined) delete root.dataset.theme;
      else root.dataset.theme = before;
      await cleanup?.();
    }
  });
});

describe('the note colour menu shows a swatch per colour (F-35)', () => {
  test('each colour has a swatch in that colour; None has an empty one', async () => {
    const cleanup = await setupEditor('page');
    const root = document.documentElement;
    const before = root.dataset.theme;
    try {
      root.dataset.theme = 'light';
      const noteId = addNote(doc, {
        xywh: '[0, 0, 400, 200]',
        displayMode: NoteDisplayMode.EdgelessOnly,
      });
      const anchorNoteId = addNote(doc);
      const anchor = doc.getBlock(anchorNoteId)!.model.children[0]!;
      const [, result] = editor.std.command.exec(insertNoteRefBlockCommand, {
        refBlockId: noteId,
        place: 'after',
        selectedModels: [anchor],
      });
      const refModel = doc.getModelById(result.insertedNoteRefBlockId)!;
      await wait(300);

      const ctx = {
        getCurrentModelByType: () => refModel,
        store: doc,
        std: editor.std,
      };
      const host = document.createElement('div');
      document.body.append(host);
      render(
        noteRefBackgroundColorAction.content(ctx as never) as TemplateResult,
        host
      );
      await wait(100);

      const actions = [...host.querySelectorAll('editor-menu-action')];
      expect(actions.map(a => a.textContent?.trim())).toEqual([
        'None',
        ...ORDER,
      ]);
      const swatches = actions.map(a =>
        (
          a.querySelector('affine-text-duotone-icon') as HTMLElement | null
        )?.style.getPropertyValue('--background')
      );
      expect(swatches).toEqual([
        'transparent',
        ...ORDER.map(name => highlight(name).light),
      ]);
      host.remove();
    } finally {
      if (before === undefined) delete root.dataset.theme;
      else root.dataset.theme = before;
      await cleanup?.();
    }
  });
});
