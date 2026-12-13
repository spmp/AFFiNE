import type { EdgelessRootBlockComponent } from '@blocksuite/affine/blocks/root';
import { ConnectorTool } from '@blocksuite/affine/gfx/connector';
import {
  type ConnectorElementModel,
  ConnectorMode,
} from '@blocksuite/affine/model';
import type { IVec } from '@blocksuite/global/gfx';
import {
  type GfxController,
  GfxControllerIdentifier,
} from '@blocksuite/std/gfx';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { getDocRootBlock } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// E13 (Jasper 2026-12-12): a connector is deleted with the objects it is
// connected to. Make that a connector property, "Delete with object": on by
// default (today's behaviour), off for a Line from the shapes menu, so the
// Line survives and its end floats where it was.
describe('Connector "Delete with object" (E13)', () => {
  let service: EdgelessRootBlockComponent['service'];
  let gfx: GfxController;

  beforeEach(async () => {
    const cleanup = await setupEditor('edgeless');
    service = getDocRootBlock(doc, editor, 'edgeless').service;
    gfx = editor.std.get(GfxControllerIdentifier);
    gfx.viewport.setViewport(1, [300, 250]);
    await wait();
    return cleanup;
  });

  function addRect(xywh: string) {
    return service.crud.addElement('shape', {
      shapeType: 'rect',
      xywh,
      index: service.generateIndex(),
    })!;
  }

  // A at [0,0,100,100], B at [300,0,100,100]; connector from A's right
  // node [100,50] to B's left node [300,50].
  async function connect(props: Record<string, unknown> = {}) {
    const a = addRect('[0, 0, 100, 100]');
    const b = addRect('[300, 0, 100, 100]');
    const cid = service.crud.addElement('connector', {
      mode: ConnectorMode.Straight,
      source: { id: a, position: [1, 0.5] },
      target: { id: b, position: [0, 0.5] },
      ...props,
    })!;
    await wait();
    return { a, b, cid };
  }

  const get = (id: string) =>
    gfx.getElementById(id) as ConnectorElementModel | null;

  function expectNear(pos: IVec | undefined, expected: IVec) {
    expect(pos).toBeDefined();
    expect(pos![0]).toBeCloseTo(expected[0], 3);
    expect(pos![1]).toBeCloseTo(expected[1], 3);
  }

  test('a connector deletes with its object by default', async () => {
    const { a, cid } = await connect();
    expect(get(cid)!.deleteWithObject).toBe(true);
    service.crud.deleteElements([gfx.getElementById(a)!]);
    await wait();
    expect(get(cid)).toBeNull();
  });

  test('with Delete with object off, the connector survives and its end floats where it was', async () => {
    const { a, b, cid } = await connect({ deleteWithObject: false });
    service.crud.deleteElements([gfx.getElementById(a)!]);
    await wait();
    const c = get(cid);
    expect(c).not.toBeNull();
    expect(c!.source.id).toBeUndefined();
    expectNear(c!.source.position, [100, 50]);
    expect(c!.target.id).toBe(b);
  });

  test('deleting both objects leaves both ends floating', async () => {
    const { a, b, cid } = await connect({ deleteWithObject: false });
    service.crud.deleteElements([
      gfx.getElementById(a)!,
      gfx.getElementById(b)!,
    ]);
    await wait();
    const c = get(cid)!;
    expect(c.source.id).toBeUndefined();
    expect(c.target.id).toBeUndefined();
    expectNear(c.source.position, [100, 50]);
    expectNear(c.target.position, [300, 50]);
  });

  test('a selected connector is still deleted with its object', async () => {
    const { a, cid } = await connect({ deleteWithObject: false });
    service.crud.deleteElements([gfx.getElementById(a)!, get(cid)!]);
    await wait();
    expect(get(cid)).toBeNull();
  });

  test('a Line from the shapes menu has Delete with object off', async () => {
    gfx.tool.setTool(ConnectorTool, {
      mode: ConnectorMode.Straight,
      line: true,
    });
    await wait();
    const tool = gfx.tool.currentTool$.peek() as ConnectorTool;
    const [x, y] = gfx.viewport.toViewCoord(500, 300);
    const [x2, y2] = gfx.viewport.toViewCoord(600, 300);
    tool.pointerDown({ x, y } as never);
    tool.dragStart();
    tool.dragMove({ x: x2, y: y2 } as never);
    tool.dragEnd();
    await wait();
    expect(get(gfx.selection.selectedIds[0])!.deleteWithObject).toBe(false);
  });

  test('the connector tool still makes connectors that delete with their object', async () => {
    gfx.tool.setTool(ConnectorTool, { mode: ConnectorMode.Straight });
    await wait();
    const tool = gfx.tool.currentTool$.peek() as ConnectorTool;
    const [x, y] = gfx.viewport.toViewCoord(500, 300);
    const [x2, y2] = gfx.viewport.toViewCoord(600, 300);
    tool.pointerDown({ x, y } as never);
    tool.dragStart();
    tool.dragMove({ x: x2, y: y2 } as never);
    tool.dragEnd();
    await wait();
    expect(get(gfx.selection.selectedIds[0])!.deleteWithObject).toBe(true);
  });

  test('Properties shows Delete with object and turning it off is saved', async () => {
    const { cid } = await connect();
    const panel = document.createElement('properties-modal') as HTMLElement & {
      host: unknown;
      model: unknown;
      inline: boolean;
      updateComplete: Promise<boolean>;
    };
    panel.host = editor.std.host;
    panel.model = get(cid);
    panel.inline = true;
    document.body.append(panel);
    await panel.updateComplete;
    await wait();
    const input = [...panel.shadowRoot!.querySelectorAll('.property-row')]
      .find(
        r =>
          r.querySelector('.property-label')?.textContent ===
          'Delete with object'
      )
      ?.querySelector('input') as HTMLInputElement | undefined;
    expect(input?.checked).toBe(true);
    input!.checked = false;
    input!.dispatchEvent(new Event('change'));
    await wait();
    expect(get(cid)!.deleteWithObject).toBe(false);
    panel.remove();
  });
});
