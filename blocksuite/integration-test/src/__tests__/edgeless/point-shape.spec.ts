import type { EdgelessRootBlockComponent } from '@blocksuite/affine/blocks/root';
import {
  getConnectionLocationsForElement,
  pointRingHit,
} from '@blocksuite/affine/gfx/connector';
import {
  mountShapeTextEditor,
  SHAPE_BROWSER_ITEMS,
  ShapeComponentConfig,
  ShapeOverlay,
  ShapeTool,
} from '@blocksuite/affine/gfx/shape';
import type { ShapeElementModel } from '@blocksuite/affine/model';
import {
  GfxControllerIdentifier,
  InteractivityIdentifier,
} from '@blocksuite/std/gfx';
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

  // Box selection picks every element whose bound touches the box, so a
  // connector attached to a point was always selected with it.
  describe('box selection around a point with a connector', () => {
    async function pointWithConnector() {
      const point = await clickPointTool(300, 300);
      const rectId = service.crud.addElement('shape', {
        shapeType: 'rect',
        xywh: '[600, 300, 100, 100]',
        index: service.generateIndex(),
      })!;
      const connectorId = service.crud.addElement('connector', {
        source: { id: point.id },
        target: { id: rectId },
        index: service.generateIndex(),
      })!;
      await wait();
      return { point, connectorId };
    }

    function boxSelect(x: number, y: number, w: number, h: number) {
      const box = {
        x,
        y,
        w,
        h,
        startX: x,
        startY: y,
        endX: x + w,
        endY: y + h,
      };
      return editor.std
        .get(InteractivityIdentifier)
        .handleBoxSelection({ box })
        .map(e => e.id);
    }

    test('a box around just the dot selects only the dot', async () => {
      const { point, connectorId } = await pointWithConnector();
      const ids = boxSelect(point.x - 6, point.y - 6, 22, 22);
      expect(ids).toContain(point.id);
      expect(ids).not.toContain(connectorId);
    });

    test('a box across the line still selects the connector', async () => {
      const { connectorId } = await pointWithConnector();
      const path = (
        service.crud.getElementById(connectorId) as unknown as {
          absolutePath: number[][];
        }
      ).absolutePath;
      const [a, b] = [path[0], path[path.length - 1]];
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const ids = boxSelect(mid[0] - 20, mid[1] - 20, 40, 40);
      expect(ids).toEqual([connectorId]);
    });

    test('a box around the whole connector selects both', async () => {
      const { point, connectorId } = await pointWithConnector();
      const ids = boxSelect(point.x - 50, point.y - 50, 1000, 1000);
      expect(ids).toContain(point.id);
      expect(ids).toContain(connectorId);
    });
  });

  test('clicking just outside the small dot still hits it', async () => {
    const point = await clickPointTool(300, 300);
    const gfx = editor.std.get(GfxControllerIdentifier);
    const zoom = gfx.viewport.zoom;
    const [cx, cy] = point.elementBound.center;
    const near = gfx.getElementByPoint(cx + 5 + 4 / zoom, cy);
    const far = gfx.getElementByPoint(cx + 5 + 20 / zoom, cy);
    expect(near?.id).toBe(point.id);
    expect(far?.id).not.toBe(point.id);
  });

  // Pressing on the dot selects/moves it; pressing on the ring just
  // outside it starts a connector (the anchor at the centre used to start
  // a connector from anywhere on the dot).
  test('the dot moves, the ring just outside it connects, at any zoom', async () => {
    const point = await clickPointTool(300, 300);
    const [cx, cy] = point.elementBound.center;
    for (const zoom of [0.5, 1, 2]) {
      const at = (screenPx: number) =>
        pointRingHit(point, [cx + 5 + screenPx / zoom, cy], zoom);
      expect(pointRingHit(point, [cx, cy], zoom)).toBe('dot');
      expect(at(-1)).toBe('dot');
      expect(at(4)).toBe('ring');
      expect(at(20)).toBe(null);
    }
  });

  test('Point is in the shape browser General shapes, not the quick shape picker', () => {
    expect(ShapeComponentConfig.map(c => c.name)).not.toContain('point');
    const names: string[] = SHAPE_BROWSER_ITEMS.map(i => i.name);
    const item = SHAPE_BROWSER_ITEMS.find(i => i.name === 'point');
    expect(item?.category).toBe('general');
    // Right after OR.
    expect(names.indexOf('point')).toBe(names.indexOf('logicOr') + 1);
  });

  test('the placement preview is the dot itself: 10x10, centred, solid', () => {
    const gfx = editor.std.get(GfxControllerIdentifier);
    const overlay = new ShapeOverlay(
      gfx,
      'point',
      {
        seed: 1,
        roughness: 0,
        strokeLineDash: [],
        stroke: '',
        fill: '',
      } as never,
      {
        shapeStyle: 'General',
        fillColor: '#ffffff',
        strokeColor: '#ff0000',
      } as never
    );
    const shape = overlay.shape as unknown as {
      xywh: number[];
      options: { fill: string; stroke: string };
    };
    const { x, y } = overlay as unknown as { x: number; y: number };
    expect(shape.xywh).toEqual([x - 5, y - 5, 10, 10]);
    expect(shape.options.fill).toBe(shape.options.stroke);
    overlay.dispose();
  });
});
