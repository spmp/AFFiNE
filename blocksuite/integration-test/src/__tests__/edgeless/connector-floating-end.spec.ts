import type { EdgelessRootBlockComponent } from '@blocksuite/affine/blocks/root';
import { OverlayIdentifier } from '@blocksuite/affine/blocks/surface';
import {
  type ConnectionOverlay,
  getConnectionLocationsForElement,
} from '@blocksuite/affine/gfx/connector';
import type {
  ConnectorElementModel,
  ShapeElementModel,
} from '@blocksuite/affine/model';
import { Bound, type IVec } from '@blocksuite/global/gfx';
import {
  type GfxController,
  GfxControllerIdentifier,
} from '@blocksuite/std/gfx';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { getDocRootBlock } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// E4 (2026-12-11): a connector end released beside a shape snapped to that
// shape's nearest node however far away it was, so an end could not be left
// floating next to a shape. An end now attaches to a node only within 8
// screen px; outline (8 px), inside-body and floating are unchanged.
describe('connector ends can float (E4)', () => {
  let service: EdgelessRootBlockComponent['service'];
  let gfx: GfxController;
  let overlay: ConnectionOverlay;
  let rectA: string;
  let rectB: string;

  beforeEach(async () => {
    const cleanup = await setupEditor('edgeless');
    service = getDocRootBlock(doc, editor, 'edgeless').service;
    gfx = editor.std.get(GfxControllerIdentifier);
    overlay = editor.std.get(
      OverlayIdentifier('connection')
    ) as unknown as ConnectionOverlay;
    rectA = service.crud.addElement('shape', {
      shapeType: 'rect',
      xywh: '[0, 0, 100, 100]',
      index: service.generateIndex(),
    })!;
    rectB = service.crud.addElement('shape', {
      shapeType: 'rect',
      xywh: '[0, 200, 100, 100]',
      index: service.generateIndex(),
    })!;
    // Both rects in view (only visible connectables are searched) and
    // zoom 1 so screen px equal model px.
    gfx.viewport.setViewport(1, [50, 150]);
    await wait();
    return cleanup;
  });

  function shape(id: string) {
    return service.crud.getElementById(id) as ShapeElementModel;
  }

  function geometry(el: ShapeElementModel, point: IVec) {
    const bound = Bound.deserialize(el.xywh);
    const inSearchBox = bound.expand(10).isPointInBound(point);
    const nearest = el.getNearestPoint(point);
    const outlineDist = Math.hypot(
      nearest[0] - point[0],
      nearest[1] - point[1]
    );
    const p = gfx.viewport.toViewCoord(point[0], point[1]);
    const anchorScreenDist = Math.min(
      ...getConnectionLocationsForElement(el).locations.map(([lx, ly]) => {
        const a = gfx.viewport.toViewCoord(
          bound.x + lx * bound.w,
          bound.y + ly * bound.h
        );
        return Math.hypot(a[0] - p[0], a[1] - p[1]);
      })
    );
    return { inSearchBox, outlineDist, anchorScreenDist };
  }

  function expectInFloatBand(el: ShapeElementModel, point: IVec) {
    const g = geometry(el, point);
    expect(g.inSearchBox).toBe(true);
    expect(g.outlineDist).toBeGreaterThanOrEqual(8);
    expect(g.anchorScreenDist).toBeGreaterThan(8);
  }

  test('an end released just beside a shape, away from its nodes, stays floating', () => {
    expectInFloatBand(shape(rectA), [109, 10]);
    const result = overlay.renderConnector([109, 10]);
    expect(result.id).toBeUndefined();
    expect(result.position).toEqual([109, 10]);
  });

  test('an end released on a node still attaches to it', () => {
    const result = overlay.renderConnector([103, 52]);
    expect(result.id).toBe(rectA);
    expect(result.position).toEqual([1, 0.5]);
  });

  test('an end released close to the outline still attaches to the outline', () => {
    expect(geometry(shape(rectA), [105, 37]).anchorScreenDist).toBeGreaterThan(
      8
    );
    const result = overlay.renderConnector([105, 37]);
    expect(result.id).toBe(rectA);
    expect(result.position![0]).toBeCloseTo(1, 2);
    expect(result.position![1]).toBeCloseTo(0.37, 2);
  });

  test('an end released inside a shape attaches to the shape', () => {
    const result = overlay.renderConnector([50, 50]);
    expect(result.id).toBe(rectA);
  });

  test('an end released far from every shape stays floating', () => {
    const result = overlay.renderConnector([300, 50]);
    expect(result.id).toBeUndefined();
    expect(result.position).toEqual([300, 50]);
  });

  test('either end of a connector can be left floating', async () => {
    const id = service.crud.addElement('connector', {
      source: { id: rectA },
      target: { id: rectB },
      index: service.generateIndex(),
    })!;
    await wait();
    const connector = service.crud.getElementById(id) as ConnectorElementModel;

    // Assigned the way the handle drag does: the other end's id is excluded.
    expectInFloatBand(shape(rectB), [109, 210]);
    connector.target = overlay.renderConnector([109, 210], [rectA]);
    expectInFloatBand(shape(rectA), [109, 10]);
    connector.source = overlay.renderConnector([109, 10], []);
    await wait();

    const after = service.crud.getElementById(id) as ConnectorElementModel;
    expect(after).toBeTruthy();
    expect(after.source.id).toBeUndefined();
    expect(after.target.id).toBeUndefined();
    expect(after.source.position).toEqual([109, 10]);
    expect(after.target.position).toEqual([109, 210]);
  });
});
