import { OverlayIdentifier } from '@blocksuite/affine/blocks/surface';
import { Bound } from '@blocksuite/global/gfx';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { setupEditor } from '../utils/setup.js';

// E12 (2026-12-10): with snap to grid on, shapes could still be moved and
// resized off the grid. Grid lines were snap *targets* with the guides'
// 8px threshold, so a position between two lines kept its off-grid value.
// Snap to grid now always lands on the grid.
type SnapOverlay = {
  setEnabled(enabled: boolean): void;
  setSnapToGrid(enabled: boolean): void;
  setGridSize(size: number): void;
  setGridSnapAnchor(anchor: string): void;
  align(bound: Bound): { dx: number; dy: number };
  alignResize(
    position: [number, number],
    direction: ('vertical' | 'horizontal')[]
  ): { dx: number; dy: number };
};

describe('snap to grid', () => {
  let snap: SnapOverlay;

  beforeEach(async () => {
    const cleanup = await setupEditor('edgeless');
    await wait();
    snap = editor.std.get(
      OverlayIdentifier('snap-manager')
    ) as unknown as SnapOverlay;
    snap.setEnabled(false);
    snap.setSnapToGrid(true);
    snap.setGridSize(100);
    snap.setGridSnapAnchor('top-left');
    return cleanup;
  });

  test('a move far from any grid line still lands on the grid', () => {
    const bound = new Bound(135, 170, 80, 60);
    const { dx, dy } = snap.align(bound);
    expect([bound.x + dx, bound.y + dy]).toEqual([100, 200]);
  });

  test('a move snaps the chosen anchor (center) to the grid', () => {
    snap.setGridSnapAnchor('center');
    const bound = new Bound(135, 170, 80, 60); // center (175, 200)
    const { dx, dy } = snap.align(bound);
    expect([bound.x + 40 + dx, bound.y + 30 + dy]).toEqual([200, 200]);
  });

  test('a resize far from any grid line still lands on the grid', () => {
    const { dx, dy } = snap.alignResize([135, 170], ['horizontal', 'vertical']);
    expect([135 + dx, 170 + dy]).toEqual([100, 200]);
  });

  test('a resize only snaps the dragged direction', () => {
    const { dx, dy } = snap.alignResize([135, 170], ['horizontal']);
    expect([135 + dx, dy]).toEqual([100, 0]);
  });

  test('with snap to grid off, nothing moves', () => {
    snap.setSnapToGrid(false);
    expect(snap.align(new Bound(135, 170, 80, 60))).toEqual({ dx: 0, dy: 0 });
  });
});
