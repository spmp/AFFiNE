import { noteRefBackgroundColors } from '@blocksuite/affine/blocks/note-ref';
import { NOTE_HIGHLIGHT_BACKGROUND_COLORS } from '@blocksuite/affine/shared/theme';
import { pickNoteColor } from '@blocksuite/affine-block-database-note-property';
import { darkTheme, lightTheme } from '@toeverything/theme';
import { describe, expect, test } from 'vitest';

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
