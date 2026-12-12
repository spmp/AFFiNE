import type { EdgelessRootBlockComponent } from '@blocksuite/affine/blocks/root';
import {
  getAnchors,
  getConnectionLocationsForElement,
} from '@blocksuite/affine/gfx/connector';
import type {
  ConnectorElementModel,
  ShapeElementModel,
} from '@blocksuite/affine/model';
import type { IVec } from '@blocksuite/global/gfx';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { getDocRootBlock } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// E9 (diagram batch 2026-12): a regular shape's number of edge nodes can be
// set per shape ("Nodes per edge" in Properties). Corners stay nodes and the
// rest are spread evenly along each edge; unset keeps today's nodes.
describe('shape edge nodes', () => {
  let service: EdgelessRootBlockComponent['service'];

  beforeEach(async () => {
    const cleanup = await setupEditor('edgeless');
    service = getDocRootBlock(doc, editor, 'edgeless').service;
    return cleanup;
  });

  async function addShape(shapeType: string, props: object = {}) {
    const id = service.crud.addElement('shape', {
      shapeType,
      xywh: '[0, 0, 100, 100]',
      index: service.generateIndex(),
      ...props,
    })!;
    await wait();
    return service.crud.getElementById(id) as ShapeElementModel;
  }

  const sorted = (list: IVec[]) =>
    list
      .map(([x, y]) => [+x.toFixed(4), +y.toFixed(4)])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  const nodes = (shape: ShapeElementModel) =>
    sorted(getConnectionLocationsForElement(shape).locations);

  test('unset keeps the current nodes (rect: corners and 3 per edge)', async () => {
    const shape = await addShape('rect');
    expect(nodes(shape)).toHaveLength(16);
  });

  test('a rect with 1 node per edge has its corners and edge midpoints', async () => {
    const shape = await addShape('rect', { edgeNodes: 1 });
    expect(nodes(shape)).toEqual(
      sorted([
        [0, 0],
        [0.5, 0],
        [1, 0],
        [1, 0.5],
        [1, 1],
        [0.5, 1],
        [0, 1],
        [0, 0.5],
      ])
    );
  });

  test('0 nodes per edge leaves only the corners', async () => {
    const shape = await addShape('diamond', { edgeNodes: 0 });
    expect(nodes(shape)).toEqual(
      sorted([
        [0.5, 0],
        [1, 0.5],
        [0.5, 1],
        [0, 0.5],
      ])
    );
  });

  test('4 nodes per edge spreads them evenly', async () => {
    const shape = await addShape('rect', { edgeNodes: 4 });
    const list = nodes(shape);
    expect(list).toHaveLength(20);
    expect(list).toContainEqual([1, 0.2]);
    expect(list).toContainEqual([0.8, 1]);
  });

  test('an ellipse keeps its 4 extremes and spreads the rest', async () => {
    const shape = await addShape('ellipse', { edgeNodes: 1 });
    const list = nodes(shape);
    expect(list).toHaveLength(8);
    expect(list).toContainEqual([1, 0.5]);
    expect(list).toContainEqual([0.5, 0]);
  });

  // The nodes drawn and attached to (getAnchors) follow the count too, also
  // for the shapes with their own built-in node layout.
  test.each([
    ['rect', 12],
    ['cube', 18],
    ['dataStorage', 12],
    ['tape', 12],
  ])('%s with 2 nodes per edge shows %i nodes', async (type, count) => {
    const shape = await addShape(type, { edgeNodes: 2 });
    expect(getAnchors(shape)).toHaveLength(count);
  });

  async function openPanel(shape: ShapeElementModel) {
    const panel = document.createElement('properties-modal') as HTMLElement & {
      host: unknown;
      model: unknown;
      inline: boolean;
      updateComplete: Promise<boolean>;
    };
    panel.host = editor.std.host;
    panel.model = shape;
    panel.inline = true;
    document.body.append(panel);
    await panel.updateComplete;
    await wait();
    return panel;
  }

  const nodesInput = (panel: HTMLElement) =>
    [...panel.shadowRoot!.querySelectorAll('.property-row')]
      .find(
        r =>
          r.querySelector('.property-label')?.textContent === 'Nodes per edge'
      )
      ?.querySelector('input') as HTMLInputElement | undefined;

  test('Properties shows Nodes per edge with the shape default', async () => {
    const panel = await openPanel(await addShape('rect'));
    expect(nodesInput(panel)?.value).toBe('3');
    panel.remove();
  });

  test('Properties has no Nodes per edge for a cloud', async () => {
    const panel = await openPanel(await addShape('cloud'));
    expect(nodesInput(panel)).toBeUndefined();
    panel.remove();
  });

  test('changing Nodes per edge moves attached connector ends to the nearest new node', async () => {
    const a = await addShape('rect');
    const b = await addShape('rect', { xywh: '[300, 0, 100, 100]' });
    const cid = service.crud.addElement('connector', {
      source: { id: a.id, position: [0.25, 0] },
      target: { id: b.id, position: [0, 0.5] },
    })!;
    await wait();
    const panel = await openPanel(a);
    const input = nodesInput(panel)!;
    input.value = '2';
    input.dispatchEvent(new Event('change'));
    await wait();
    expect(a.edgeNodes).toBe(2);
    const c = service.crud.getElementById(cid) as ConnectorElementModel;
    const [x, y] = c.source.position!;
    expect([+x.toFixed(4), y]).toEqual([0.3333, 0]);
    // the other shape's end is untouched
    expect(c.target.position).toEqual([0, 0.5]);
    panel.remove();
  });
});
