import {
  ConnectorElementModel,
  FrameBlockModel,
  NoteBlockModel,
  ShapeElementModel,
} from '@blocksuite/affine/model';
import { describe, expect, it } from 'vitest';

import { hasObjectProperties } from './object-properties.utils';

// The right-hand Properties panel shows the selected object's properties.
// Frames have a section (aspect ratio, inner frames, grid, notes) but the
// panel only took shapes and connectors (and notes), so a selected frame
// showed nothing.

const fake = <T extends object>(cls: { prototype: T }) =>
  Object.create(cls.prototype) as T;

describe('hasObjectProperties', () => {
  it('takes shapes, connectors, notes and frames', () => {
    expect(hasObjectProperties(fake(ShapeElementModel))).toBe(true);
    expect(hasObjectProperties(fake(ConnectorElementModel))).toBe(true);
    expect(hasObjectProperties(fake(NoteBlockModel))).toBe(true);
    expect(hasObjectProperties(fake(FrameBlockModel))).toBe(true);
  });

  it('nothing else', () => {
    expect(hasObjectProperties({} as never)).toBe(false);
    expect(hasObjectProperties(null)).toBe(false);
  });
});
