import type { EdgelessRootBlockComponent } from '@blocksuite/affine/blocks/root';
import { normalizeShapeBound } from '@blocksuite/affine/gfx/shape';
import type { ShapeElementModel } from '@blocksuite/affine/model';
import { Bound } from '@blocksuite/global/gfx';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { getDocRootBlock } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// E2 (2026-12-10): a shape's text can be set not to wrap ("Wrap text" in
// the Properties panel); unset keeps today's wrapping.
describe('shape text wrap', () => {
  let service: EdgelessRootBlockComponent['service'];

  beforeEach(async () => {
    const cleanup = await setupEditor('edgeless');
    service = getDocRootBlock(doc, editor, 'edgeless').service;
    return cleanup;
  });

  async function addNarrowShapeWithLongText() {
    const id = service.crud.addElement('shape', {
      shapeType: 'rect',
      xywh: '[0, 0, 100, 40]',
      text: 'one two three four five six seven eight nine ten',
      index: service.generateIndex(),
    })!;
    await wait();
    return service.crud.getElementById(id) as ShapeElementModel;
  }

  const fittedHeight = (shape: ShapeElementModel) =>
    normalizeShapeBound(shape, new Bound(0, 0, 100, 10)).h;

  test('text wraps by default: a narrow shape needs several lines', async () => {
    const shape = await addNarrowShapeWithLongText();
    const wrapped = fittedHeight(shape);
    service.crud.updateElement(shape.id, { textWrap: false });
    await wait();
    const oneLine = fittedHeight(shape);
    expect(wrapped).toBeGreaterThan(oneLine * 2);
  });

  test('the Properties panel turns wrapping off for one shape', async () => {
    const shape = await addNarrowShapeWithLongText();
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

    const row = [...panel.shadowRoot!.querySelectorAll('.property-row')].find(
      r => r.querySelector('.property-label')?.textContent === 'Wrap text'
    );
    expect(row).toBeTruthy();
    const box = row!.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    expect(box.checked).toBe(true);
    box.click();
    await wait();

    expect(
      (service.crud.getElementById(shape.id) as ShapeElementModel).textWrap
    ).toBe(false);
    panel.remove();
  });
});
