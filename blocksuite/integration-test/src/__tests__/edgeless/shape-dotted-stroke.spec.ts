import type { EdgelessRootBlockComponent } from '@blocksuite/affine/blocks/root';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { wait } from '../utils/common.js';
import { getDocRootBlock } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// Jasper 2026-12-14: the fine dotted line style (pr/03) draws on connectors
// but General-style shapes drew it solid: drawGeneralShape lost its 'dot'
// case in fc59ae6ad7 (collapsible containers and mind-map shapes).
describe('Shape dotted stroke', () => {
  let service: EdgelessRootBlockComponent['service'];
  let dashes: number[][];

  beforeEach(async () => {
    const cleanup = await setupEditor('edgeless');
    service = getDocRootBlock(doc, editor, 'edgeless').service;
    dashes = [];
    const original = CanvasRenderingContext2D.prototype.setLineDash;
    vi.spyOn(
      CanvasRenderingContext2D.prototype,
      'setLineDash'
    ).mockImplementation(function (
      this: CanvasRenderingContext2D,
      segments: Iterable<number>
    ) {
      dashes.push([...segments]);
      original.call(this, segments);
    });
    return cleanup;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('control: a General rect with the dashed style draws dashes', async () => {
    service.crud.addElement('shape', {
      shapeType: 'rect',
      shapeStyle: 'General',
      strokeStyle: 'dash',
      strokeWidth: 4,
      xywh: '[0, 0, 200, 100]',
      index: service.generateIndex(),
    });
    await wait(200);
    expect(dashes).toContainEqual([12, 12]);
  });

  test.each(['rect', 'ellipse', 'diamond', 'triangle'])(
    'a General %s with the dotted style draws dots',
    async shapeType => {
      service.crud.addElement('shape', {
        shapeType,
        shapeStyle: 'General',
        strokeStyle: 'dot',
        strokeWidth: 4,
        xywh: '[0, 0, 200, 100]',
        index: service.generateIndex(),
      });
      await wait(200);
      expect(dashes).toContainEqual([4, 10]);
    }
  );

  test.each([
    ['Scribbled', 'rect'],
    ['Scribbled', 'ellipse'],
    ['General', 'hexagon'],
    ['General', 'cloud'],
    ['General', 'cylinder'],
  ])(
    'a %s %s with the dotted style draws dots',
    async (shapeStyle, shapeType) => {
      service.crud.addElement('shape', {
        shapeType,
        shapeStyle,
        strokeStyle: 'dot',
        strokeWidth: 4,
        xywh: '[0, 0, 200, 100]',
        index: service.generateIndex(),
      });
      await wait(200);
      expect(dashes).toContainEqual([4, 10]);
    }
  );
});
