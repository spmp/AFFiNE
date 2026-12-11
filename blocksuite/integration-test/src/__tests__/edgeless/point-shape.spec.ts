import type { EdgelessRootBlockComponent } from '@blocksuite/affine/blocks/root';
import { getConnectionLocationsForElement } from '@blocksuite/affine/gfx/connector';
import { mountShapeTextEditor, ShapeTool } from '@blocksuite/affine/gfx/shape';
import type { ShapeElementModel } from '@blocksuite/affine/model';
import { GfxControllerIdentifier } from '@blocksuite/std/gfx';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { getDocRootBlock } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// E3 (2026-12-10): Point, a basic shape that is just a dot and a node.
describe('point shape', () => {
  let service: EdgelessRootBlockComponent['service'];

  beforeEach(async () => {
    const cleanup = await setupEditor('edgeless');
    service = getDocRootBlock(doc, editor, 'edgeless').service;
    return cleanup;
  });

  async function clickPointTool(x: number, y: number) {
    const gfx = editor.std.get(GfxControllerIdentifier);
    gfx.tool.setTool(ShapeTool, { shapeName: 'point' as never });
    await wait();
    const tool = gfx.tool.currentTool$.peek() as ShapeTool;
    tool.click({ point: { x, y } } as never);
    await wait();
    const [id] = gfx.selection.selectedIds;
    return service.crud.getElementById(id) as ShapeElementModel;
  }

  test('clicking with the Point tool makes a 10x10 dot filled with its stroke colour', async () => {
    const point = await clickPointTool(300, 300);
    expect(point.shapeType).toBe('point');
    expect([point.w, point.h]).toEqual([10, 10]);
    expect(point.filled).toBe(true);
    expect(point.fillColor).toEqual(point.strokeColor);
  });

  test('a point has one node, at its centre', async () => {
    const point = await clickPointTool(300, 300);
    expect(getConnectionLocationsForElement(point).locations).toEqual([
      [0.5, 0.5],
    ]);
  });

  test('a point has no text: double-click does not open the text editor', async () => {
    const point = await clickPointTool(300, 300);
    const root = getDocRootBlock(doc, editor, 'edgeless');
    mountShapeTextEditor(point, root);
    await wait();
    expect(document.querySelector('edgeless-shape-text-editor')).toBeNull();
  });
});
