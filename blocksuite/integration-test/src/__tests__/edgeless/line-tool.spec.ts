import type { EdgelessRootBlockComponent } from '@blocksuite/affine/blocks/root';
import { getSurfaceBlock } from '@blocksuite/affine/blocks/surface';
import {
  ConnectorTool,
  type ConnectorToolOptions,
} from '@blocksuite/affine/gfx/connector';
import { SHAPE_BROWSER_ITEMS } from '@blocksuite/affine/gfx/shape';
import {
  type ConnectorElementModel,
  ConnectorMode,
  PointStyle,
} from '@blocksuite/affine/model';
import type { IVec } from '@blocksuite/global/gfx';
import {
  type GfxController,
  GfxControllerIdentifier,
  type GfxModel,
} from '@blocksuite/std/gfx';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { getDocRootBlock } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// E4/E7 (2026-12-11): "Line" in the shape browser's General shapes, after
// Point: a straight connector with no end styles, drawn anywhere (its ends
// float unless dropped on a node).
describe('Line', () => {
  beforeEach(async () => {
    const cleanup = await setupEditor('edgeless');
    return cleanup;
  });

  test('Line is in General, right after Point', () => {
    const names: string[] = SHAPE_BROWSER_ITEMS.map(i => i.name);
    const line = SHAPE_BROWSER_ITEMS.find(i => i.name === 'line');
    expect(line?.category).toBe('general');
    expect(names.indexOf('line')).toBe(names.indexOf('point') + 1);
  });

  test('the line tool draws a straight, floating connector with no end styles', async () => {
    const gfx = editor.std.get(GfxControllerIdentifier);
    gfx.tool.setTool(ConnectorTool, {
      mode: ConnectorMode.Straight,
      line: true,
    });
    await wait();
    const tool = gfx.tool.currentTool$.peek() as ConnectorTool;
    tool.pointerDown({ x: 200, y: 200 } as never);
    tool.dragStart();
    tool.dragMove({ x: 400, y: 260 } as never);
    tool.dragEnd();
    await wait();

    const [id] = gfx.selection.selectedIds;
    const line = gfx.getElementById(id) as ConnectorElementModel;
    expect(line.mode).toBe(ConnectorMode.Straight);
    expect(line.frontEndpointStyle).toBe(PointStyle.None);
    expect(line.rearEndpointStyle).toBe(PointStyle.None);
    expect(line.source.id).toBeUndefined();
    expect(line.target.id).toBeUndefined();
  });
});

// E7 UAT (2026-12-11): the Line tool's ends attached to a frame (or any
// body) they started or ended inside, so a Line drawn on a framed board was
// glued to the frame, and a click with the tool drew nothing. Decided: Line
// ends attach only on a node or an outline; a click places a short line.
describe('Line ends attach only to a node or outline (E7 UAT 2026-12-11)', () => {
  let service: EdgelessRootBlockComponent['service'];
  let gfx: GfxController;
  let frameId: string;

  beforeEach(async () => {
    const cleanup = await setupEditor('edgeless');
    service = getDocRootBlock(doc, editor, 'edgeless').service;
    gfx = editor.std.get(GfxControllerIdentifier);
    const surfaceId = getSurfaceBlock(doc)!.id;
    frameId = service.crud.addBlock(
      'affine:frame',
      { xywh: '[100, 100, 400, 300]' },
      surfaceId
    );
    // Frame fully in view (only visible connectables are searched) and
    // zoom 1 so screen px equal model px.
    gfx.viewport.setViewport(1, [300, 250]);
    await wait();
    return cleanup;
  });

  const LINE: ConnectorToolOptions = {
    mode: ConnectorMode.Straight,
    line: true,
  };

  async function activate(option: ConnectorToolOptions) {
    gfx.tool.setTool(ConnectorTool, option);
    await wait();
    return gfx.tool.currentTool$.peek() as ConnectorTool;
  }

  function view(p: IVec) {
    const [x, y] = gfx.viewport.toViewCoord(p[0], p[1]);
    return { x, y } as never;
  }

  async function drawConnector(
    option: ConnectorToolOptions,
    from: IVec,
    to: IVec
  ) {
    const tool = await activate(option);
    tool.pointerDown(view(from));
    tool.dragStart();
    tool.dragMove(view(to));
    tool.dragEnd();
    await wait();
    const connector = gfx.getElementById(
      gfx.selection.selectedIds[0]
    ) as ConnectorElementModel;
    expect(connector).toBeTruthy();
    return connector;
  }

  function expectNear(pos: IVec | undefined, expected: IVec) {
    expect(pos).toBeDefined();
    expect(pos![0]).toBeCloseTo(expected[0], 3);
    expect(pos![1]).toBeCloseTo(expected[1], 3);
  }

  test('a line drawn inside a frame floats at both ends', async () => {
    const line = await drawConnector(LINE, [200, 200], [400, 300]);
    expect(line.source.id).toBeUndefined();
    expect(line.target.id).toBeUndefined();
    expectNear(line.source.position, [200, 200]);
    expectNear(line.target.position, [400, 300]);
  });

  test('a line dragged from outside into a frame ends floating', async () => {
    const line = await drawConnector(LINE, [650, 250], [300, 250]);
    expect(line.target.id).toBeUndefined();
    expectNear(line.target.position, [300, 250]);
  });

  test('a line from one node to another still attaches both ends', async () => {
    const a = service.crud.addElement('shape', {
      shapeType: 'rect',
      xywh: '[600, 0, 100, 100]',
      index: service.generateIndex(),
    })!;
    const b = service.crud.addElement('shape', {
      shapeType: 'rect',
      xywh: '[600, 450, 100, 100]',
      index: service.generateIndex(),
    })!;
    await wait();
    // Preconditions: A's bottom-middle and B's top-middle nodes.
    const [ax, ay, aw, ah] = JSON.parse(
      (gfx.getElementById(a) as GfxModel).xywh
    ) as number[];
    const [bx, by, bw] = JSON.parse(
      (gfx.getElementById(b) as GfxModel).xywh
    ) as number[];
    expect([ax + 0.5 * aw, ay + ah]).toEqual([650, 100]);
    expect([bx + 0.5 * bw, by]).toEqual([650, 450]);

    const line = await drawConnector(LINE, [650, 100], [650, 450]);
    expect(line.source.id).toBe(a);
    expect(line.source.position).toEqual([0.5, 1]);
    expect(line.target.id).toBe(b);
    expect(line.target.position).toEqual([0.5, 0]);
  });

  test('a click with the line tool places a short horizontal floating line and returns to the default tool', async () => {
    const tool = await activate(LINE);
    const at = view([200, 200]);
    tool.pointerDown(at);
    tool.pointerUp(at);
    tool.click(at);
    await wait();

    expect(gfx.selection.selectedIds.length).toBe(1);
    const line = gfx.getElementById(
      gfx.selection.selectedIds[0]
    ) as ConnectorElementModel;
    expect(line.mode).toBe(ConnectorMode.Straight);
    expect(line.frontEndpointStyle).toBe(PointStyle.None);
    expect(line.rearEndpointStyle).toBe(PointStyle.None);
    expect(line.source.id).toBeUndefined();
    expect(line.target.id).toBeUndefined();
    expectNear(line.source.position, [200, 200]);
    expectNear(line.target.position, [300, 200]);
    expect(gfx.tool.currentToolName$.peek()).toBe('default');
  });

  // Jasper 2026-12-11: an end attaches to a frame only when dropped on one
  // of its nodes, like any element (no special case).
  test('the connector tool dragged into a frame off its nodes floats', async () => {
    const connector = await drawConnector(
      { mode: ConnectorMode.Straight },
      [650, 250],
      [300, 250]
    );
    expect(connector.target.id).toBeUndefined();
  });

  test("the connector tool dropped on a frame's node attaches to the frame", async () => {
    // the frame's right node: [100 + 400, 100 + 300 / 2]
    const connector = await drawConnector(
      { mode: ConnectorMode.Straight },
      [650, 250],
      [500, 250]
    );
    expect(connector.target.id).toBe(frameId);
  });
});
