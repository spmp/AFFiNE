import type { EdgelessRootBlockComponent } from '@blocksuite/affine/blocks/root';
import { getShapeNodes } from '@blocksuite/affine/gfx/connector';
import {
  layoutNodeLabels,
  nodeLabelTextStyle,
} from '@blocksuite/affine/gfx/shape';
import type { ShapeElementModel } from '@blocksuite/affine/model';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { getDocRootBlock } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// E11 (diagram batch 2026-12): text labels on a shape's connector nodes.
// Turned on per shape in Properties ("Node labels"), placed Inside (default)
// or Outside the shape, written Perpendicular to the edge at the node
// (default) or Horizontal, in their own font, size and distance from the
// node (UAT 2026-12-12).
describe('shape node labels', () => {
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

  test('each node of a rect has a key, a point on the outline and an outward normal', async () => {
    const shape = await addShape('rect', { edgeNodes: 1 });
    const nodes = getShapeNodes(shape);
    expect(nodes).toHaveLength(8);
    const right = nodes.find(n => n.key === '1.000,0.500')!;
    expect(right.point).toEqual([100, 50]);
    expect(right.normal[0]).toBeCloseTo(1);
    expect(right.normal[1]).toBeCloseTo(0);
    const corner = nodes.find(n => n.key === '0.000,0.000')!;
    expect(corner.normal[0]).toBeCloseTo(-Math.SQRT1_2);
    expect(corner.normal[1]).toBeCloseTo(-Math.SQRT1_2);
  });

  test('a cloud has no label nodes', async () => {
    expect(getShapeNodes(await addShape('cloud'))).toEqual([]);
  });

  const layout = (shape: ShapeElementModel) =>
    layoutNodeLabels(shape, getShapeNodes(shape));

  test('labels are only laid out when Node labels is on', async () => {
    const shape = await addShape('rect', {
      edgeNodes: 1,
      nodeLabels: { '1.000,0.500': 'out' },
    });
    expect(layout(shape)).toEqual([]);
    service.crud.updateElement(shape.id, { nodeLabelsEnabled: true });
    expect(layout(shape)).toHaveLength(1);
  });

  test('Outside + Horizontal: the label starts just right of a right-edge node', async () => {
    const shape = await addShape('rect', {
      edgeNodes: 1,
      nodeLabelsEnabled: true,
      nodeLabelPlacement: 'outside',
      nodeLabelOrientation: 'horizontal',
      nodeLabels: { '1.000,0.500': 'out', '0.500,0.000': 'top' },
    });
    const [right, top] = ['out', 'top'].map(t =>
      layout(shape).find(l => l.lines[0] === t)!
    );
    expect(right.x).toBeGreaterThan(100);
    expect(right.y).toBeCloseTo(50);
    expect(right.align).toBe('left');
    expect(right.angle).toBe(0);
    // above the top edge, centred on the node, growing upwards
    expect(top.x).toBeCloseTo(50);
    expect(top.y).toBeLessThan(0);
    expect(top.align).toBe('center');
    expect(top.vertical).toBe('bottom');
  });

  test('Inside: the label sits inside the shape, ending at the node', async () => {
    const shape = await addShape('rect', {
      edgeNodes: 1,
      nodeLabelsEnabled: true,
      nodeLabelPlacement: 'inside',
      nodeLabelOrientation: 'horizontal',
      nodeLabels: { '1.000,0.500': 'in' },
    });
    const [label] = layout(shape);
    expect(label.x).toBeLessThan(100);
    expect(label.align).toBe('right');
  });

  test('Perpendicular: a top-edge label reads upwards along the normal', async () => {
    const shape = await addShape('rect', {
      edgeNodes: 1,
      nodeLabelsEnabled: true,
      nodeLabelPlacement: 'outside',
      nodeLabelOrientation: 'perpendicular',
      nodeLabels: { '0.500,0.000': 'up', '0.000,0.500': 'left' },
    });
    const up = layout(shape).find(l => l.lines[0] === 'up')!;
    expect(up.angle).toBeCloseTo(-Math.PI / 2);
    expect(up.align).toBe('left');
    // a left-edge label is turned the right way up: it ends at the node
    const left = layout(shape).find(l => l.lines[0] === 'left')!;
    expect(left.angle).toBeCloseTo(0);
    expect(left.align).toBe('right');
  });

  test('by default a label is Inside and Perpendicular', async () => {
    const shape = await addShape('rect', {
      edgeNodes: 1,
      nodeLabelsEnabled: true,
      nodeLabels: { '1.000,0.500': 'in', '0.500,0.000': 'down' },
    });
    // right edge: reads leftwards into the shape, turned the right way up
    const right = layout(shape).find(l => l.lines[0] === 'in')!;
    expect(right.x).toBeLessThan(100);
    expect(right.angle).toBeCloseTo(0);
    expect(right.align).toBe('right');
    // top edge: runs down into the shape
    const top = layout(shape).find(l => l.lines[0] === 'down')!;
    expect(top.y).toBeGreaterThan(0);
    expect(top.angle).toBeCloseTo(Math.PI / 2);
  });

  test('Label distance sets the gap between node and label', async () => {
    const shape = await addShape('rect', {
      edgeNodes: 1,
      nodeLabelsEnabled: true,
      nodeLabelPlacement: 'outside',
      nodeLabelGap: 20,
      nodeLabels: { '1.000,0.500': 'out' },
    });
    expect(layout(shape)[0].x).toBeCloseTo(120);
  });

  test('labels have their own font and size, defaulting from the shape', async () => {
    const shape = await addShape('rect', { fontSize: 20 });
    expect(nodeLabelTextStyle(shape)).toMatchObject({
      fontFamily: shape.fontFamily,
      fontSize: 12,
    });
    service.crud.updateElement(shape.id, {
      nodeLabelFontFamily: 'blocksuite:surface:Kalam',
      nodeLabelFontSize: 18,
    });
    expect(nodeLabelTextStyle(shape)).toMatchObject({
      fontFamily: 'blocksuite:surface:Kalam',
      fontSize: 18,
    });
  });

  test('Shift+Enter lines are kept as separate lines', async () => {
    const shape = await addShape('rect', {
      edgeNodes: 1,
      nodeLabelsEnabled: true,
      nodeLabels: { '1.000,0.500': 'a\nb' },
    });
    expect(layout(shape)[0].lines).toEqual(['a', 'b']);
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

  const row = (panel: HTMLElement, label: string) =>
    [...panel.shadowRoot!.querySelectorAll('.property-row')].find(
      r => r.querySelector('.property-label')?.textContent === label
    );

  test('Properties: Node labels turns labels on and shows their options', async () => {
    const shape = await addShape('rect');
    const panel = await openPanel(shape);
    expect(row(panel, 'Label position')).toBeUndefined();
    const box = row(panel, 'Node labels')!.querySelector('input')!;
    box.click();
    await wait();
    expect(shape.nodeLabelsEnabled).toBe(true);
    await (panel as unknown as { updateComplete: Promise<boolean> })
      .updateComplete;
    const select = (label: string) =>
      row(panel, label)!.querySelector('select')!;
    const input = (label: string) => row(panel, label)!.querySelector('input')!;
    // the defaults are shown
    expect(select('Label position').value).toBe('inside');
    expect(select('Label direction').value).toBe('perpendicular');
    expect(input('Label size').value).toBe(
      String(nodeLabelTextStyle(shape).fontSize)
    );
    expect(input('Label distance').value).toBe('6');
    expect(select('Label font').value).toBe(shape.fontFamily);

    const choose = (el: HTMLSelectElement | HTMLInputElement, v: string) => {
      el.value = v;
      el.dispatchEvent(new Event('change'));
    };
    choose(select('Label position'), 'outside');
    choose(select('Label direction'), 'horizontal');
    choose(input('Label size'), '16');
    choose(input('Label distance'), '10');
    choose(select('Label font'), 'blocksuite:surface:Kalam');
    await wait();
    expect(shape.nodeLabelPlacement).toBe('outside');
    expect(shape.nodeLabelOrientation).toBe('horizontal');
    expect(shape.nodeLabelFontSize).toBe(16);
    expect(shape.nodeLabelGap).toBe(10);
    expect(shape.nodeLabelFontFamily).toBe('blocksuite:surface:Kalam');
    panel.remove();
  });

  test('Properties: no Node labels for a cloud', async () => {
    const panel = await openPanel(await addShape('cloud'));
    expect(row(panel, 'Node labels')).toBeUndefined();
    panel.remove();
  });

  test('changing Nodes per edge moves each label to the nearest new node', async () => {
    const shape = await addShape('rect', {
      nodeLabelsEnabled: true,
      // default rect nodes: 3 per edge
      nodeLabels: { '1.000,0.250': 'a', '0.500,1.000': 'b' },
    });
    const panel = await openPanel(shape);
    const input = row(panel, 'Nodes per edge')!.querySelector('input')!;
    input.value = '1';
    input.dispatchEvent(new Event('change'));
    await wait();
    // [1, 0.25] is as near [1, 0] as [1, 0.5]: the first one found wins,
    // and every label survives
    expect(Object.values(shape.nodeLabels!).sort()).toEqual(['a', 'b']);
    expect(shape.nodeLabels!['0.500,1.000']).toBe('b');
    panel.remove();
  });
});
