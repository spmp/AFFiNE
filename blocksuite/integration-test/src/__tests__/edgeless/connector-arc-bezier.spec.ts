import type { EdgelessRootBlockComponent } from '@blocksuite/affine/blocks/root';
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

// E6 (Jasper 2026-12-10): Arc and Bezier connector types, drawn as fine
// polylines. Arc has a radius (its sign picks the side; positive bulges to
// the left of start -> end, i.e. up for a left-to-right line); Bezier has
// two control points, offsets from the start and from the end.
describe('Arc and Bezier connectors (E6)', () => {
  let service: EdgelessRootBlockComponent['service'];
  let gfx: GfxController;

  beforeEach(async () => {
    const cleanup = await setupEditor('edgeless');
    service = getDocRootBlock(doc, editor, 'edgeless').service;
    gfx = editor.std.get(GfxControllerIdentifier);
    return cleanup;
  });

  async function addConnector(props: Record<string, unknown>) {
    const id = service.crud.addElement('connector', {
      source: { position: [0, 0] },
      target: { position: [200, 0] },
      ...props,
    })!;
    await wait();
    return gfx.getElementById(id) as ConnectorElementModel;
  }

  const near = (a: IVec, b: IVec, d = 1) =>
    Math.abs(a[0] - b[0]) <= d && Math.abs(a[1] - b[1]) <= d;

  test('Arc and Bezier are connector modes with names', () => {
    expect(ConnectorMode.Arc).toBe(4);
    expect(ConnectorMode.Bezier).toBe(5);
  });

  test('an arc with radius 100 over 200 is a half circle bulging up', async () => {
    const c = await addConnector({ mode: ConnectorMode.Arc, arcRadius: 100 });
    const path = c.absolutePath;
    expect(path.length).toBeGreaterThan(8);
    expect(near(path[0], [0, 0])).toBe(true);
    expect(near(path[path.length - 1], [200, 0])).toBe(true);
    for (const p of path) {
      expect(Math.hypot(p[0] - 100, p[1])).toBeCloseTo(100, 0);
    }
    expect(near(c.getPointByOffsetDistance(0.5), [100, -100], 2)).toBe(true);
    expect(c.h).toBeCloseTo(100, 0);
  });

  test('a negative radius bulges the other way', async () => {
    const c = await addConnector({ mode: ConnectorMode.Arc, arcRadius: -100 });
    expect(near(c.getPointByOffsetDistance(0.5), [100, 100], 2)).toBe(true);
  });

  test('a radius under half the distance is a half circle', async () => {
    const c = await addConnector({ mode: ConnectorMode.Arc, arcRadius: 10 });
    expect(near(c.getPointByOffsetDistance(0.5), [100, -100], 2)).toBe(true);
  });

  test('an arc with no radius uses the distance between the ends', async () => {
    const c = await addConnector({ mode: ConnectorMode.Arc });
    // radius 200 over a chord of 200: sagitta 200 - sqrt(200^2 - 100^2)
    const sagitta = 200 - Math.sqrt(200 ** 2 - 100 ** 2);
    expect(near(c.getPointByOffsetDistance(0.5), [100, -sagitta], 2)).toBe(
      true
    );
  });

  test('a bezier passes through the cubic of its control points', async () => {
    const c = await addConnector({
      mode: ConnectorMode.Bezier,
      target: { position: [300, 0] },
      bezierControls: [
        [0, -100],
        [0, -100],
      ],
    });
    const path = c.absolutePath;
    expect(path.length).toBeGreaterThan(8);
    expect(near(path[0], [0, 0])).toBe(true);
    expect(near(path[path.length - 1], [300, 0])).toBe(true);
    // B(0.5) = (150, -75)
    expect(path.some(p => near(p, [150, -75], 1))).toBe(true);
  });

  test('a bezier with no controls still curves', async () => {
    const c = await addConnector({ mode: ConnectorMode.Bezier });
    const mid = c.getPointByOffsetDistance(0.5);
    expect(Math.abs(mid[1])).toBeGreaterThan(10);
  });

  test('the arc follows its ends', async () => {
    const c = await addConnector({ mode: ConnectorMode.Arc, arcRadius: 100 });
    service.crud.updateElement(c.id, {
      source: { position: [0, 100] },
      target: { position: [200, 100] },
    });
    await wait();
    expect(near(c.getPointByOffsetDistance(0.5), [100, 0], 2)).toBe(true);
  });

  async function openPanel(model: ConnectorElementModel) {
    const panel = document.createElement('properties-modal') as HTMLElement & {
      host: unknown;
      model: unknown;
      inline: boolean;
      updateComplete: Promise<boolean>;
    };
    panel.host = editor.std.host;
    panel.model = model;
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

  test('Properties: Connector type offers Arc and Bezier', async () => {
    const panel = await openPanel(
      await addConnector({ mode: ConnectorMode.Straight })
    );
    const labels = [
      ...(row(panel, 'Connector type')?.querySelectorAll('option') ?? []),
    ].map(o => o.textContent?.trim());
    expect(labels).toContain('Arc');
    expect(labels).toContain('Bezier');
    expect(row(panel, 'Arc radius')).toBeUndefined();
    panel.remove();
  });

  test('Properties: an arc has a radius, a bezier its control points', async () => {
    const arc = await addConnector({ mode: ConnectorMode.Arc, arcRadius: 150 });
    let panel = await openPanel(arc);
    const radius = row(panel, 'Arc radius')?.querySelector(
      'input'
    ) as HTMLInputElement;
    expect(radius.value).toBe('150');
    radius.value = '-120';
    radius.dispatchEvent(new Event('change'));
    await wait();
    expect(arc.arcRadius).toBe(-120);
    panel.remove();

    const bezier = await addConnector({
      mode: ConnectorMode.Bezier,
      bezierControls: [
        [10, -20],
        [-30, -40],
      ],
    });
    panel = await openPanel(bezier);
    const input = (label: string) =>
      row(panel, label)?.querySelector('input') as HTMLInputElement;
    expect(input('Start control X').value).toBe('10');
    expect(input('Start control Y').value).toBe('-20');
    expect(input('End control X').value).toBe('-30');
    expect(input('End control Y').value).toBe('-40');
    input('End control Y').value = '-90';
    input('End control Y').dispatchEvent(new Event('change'));
    await wait();
    expect(bezier.bezierControls).toEqual([
      [10, -20],
      [-30, -90],
    ]);
    panel.remove();
  });
});
