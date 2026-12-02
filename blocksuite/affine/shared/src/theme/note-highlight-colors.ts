import { darkTheme, lightTheme } from '@toeverything/theme';

const NAMES = [
  'Red',
  'Orange',
  'Yellow',
  'Green',
  'Teal',
  'Blue',
  'Purple',
  'Grey',
] as const;

/**
 * Note background colours: the text highlight background colours, in the
 * highlight menu's order, as `{ light, dark }` tokens so a stored colour
 * follows the theme (resolve with `resolveColor` at render time).
 */
export const NOTE_HIGHLIGHT_BACKGROUND_COLORS = NAMES.map(name => ({
  name,
  color: {
    light: lightTheme[`textHighlight${name}`],
    dark: darkTheme[`textHighlight${name}`],
  },
}));
