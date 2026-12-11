import type { EdgelessRootBlockComponent } from '@blocksuite/affine/blocks/root';
import { mountShapeTextEditor } from '@blocksuite/affine/gfx/shape';
import { type ShapeElementModel, TextResizing } from '@blocksuite/affine/model';
import { userEvent } from '@vitest/browser/context';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { getDocRootBlock } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// 2026-12-11 (UAT of E1/E2): a shape's "Text resizing" modes, as Jasper
// expects them:
// - Auto height (default): width kept, grows taller to fit the wrapped text.
// - Width and height: grows to fit the text (lines unwrapped), never smaller
//   than the shape was when editing started; it used to collapse to one
//   character.
// - None: keeps its size.
// - Auto width is not a shape mode (no shape support), so it isn't offered.
// Changing the mode in the Properties panel fits the shape at once, and
// "Wrap text" is disabled where it can't apply.
describe('shape text resizing modes', () => {
  let service: EdgelessRootBlockComponent['service'];

  beforeEach(async () => {
    const cleanup = await setupEditor('edgeless');
    service = getDocRootBlock(doc, editor, 'edgeless').service;
    return cleanup;
  });

  const LONG = 'one two three four five six seven eight nine ten';

  async function addShape(textResizing: TextResizing, text?: string) {
    const id = service.crud.addElement('shape', {
      shapeType: 'rect',
      xywh: '[0, 0, 140, 100]',
      textResizing,
      ...(text ? { text } : {}),
      index: service.generateIndex(),
    })!;
    await wait();
    return service.crud.getElementById(id) as ShapeElementModel;
  }

  async function edit(shape: ShapeElementModel, text: string) {
    mountShapeTextEditor(shape, getDocRootBlock(doc, editor, 'edgeless'));
    await wait(200);
    await userEvent.keyboard(text);
    await wait(300);
  }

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
    )!;

  async function chooseMode(panel: HTMLElement, mode: TextResizing) {
    const select = row(panel, 'Text resizing').querySelector('select')!;
    select.value = String(mode);
    select.dispatchEvent(new Event('change'));
    // the fit runs after a lazy import
    await wait(200);
  }

  test('Auto width is not offered for shapes', async () => {
    const panel = await openPanel(await addShape(TextResizing.AUTO_HEIGHT));
    const labels = [
      ...row(panel, 'Text resizing').querySelectorAll('option'),
    ].map(o => o.textContent!.trim());
    expect(labels).toEqual(['None', 'Auto height', 'Width and height']);
    panel.remove();
  });

  test('Width and height never collapses below the starting size', async () => {
    const shape = await addShape(TextResizing.AUTO_WIDTH_AND_HEIGHT);
    await edit(shape, 'a');
    expect(shape.w).toBeGreaterThanOrEqual(140);
    expect(shape.h).toBeGreaterThanOrEqual(100);
  }, 60_000);

  test('Width and height widens for a long line', async () => {
    const shape = await addShape(TextResizing.AUTO_WIDTH_AND_HEIGHT);
    await edit(shape, LONG);
    expect(shape.w).toBeGreaterThan(140);
    expect(shape.h).toBeGreaterThanOrEqual(100);
  }, 60_000);

  test('choosing Auto height in the panel fits the height to the text', async () => {
    const shape = await addShape(TextResizing.NONE, LONG);
    service.crud.updateElement(shape.id, { xywh: '[0, 0, 100, 40]' });
    await wait();
    const panel = await openPanel(shape);
    await chooseMode(panel, TextResizing.AUTO_HEIGHT);
    await expect.poll(() => shape.h).toBeGreaterThan(40);
    expect(shape.w).toBe(100);
    panel.remove();
  });

  test('choosing Width and height in the panel widens to the longest line', async () => {
    const shape = await addShape(TextResizing.NONE, LONG);
    service.crud.updateElement(shape.id, { xywh: '[0, 0, 100, 40]' });
    await wait();
    const panel = await openPanel(shape);
    await chooseMode(panel, TextResizing.AUTO_WIDTH_AND_HEIGHT);
    await expect.poll(() => shape.w).toBeGreaterThan(300);
    expect(shape.h).toBeGreaterThanOrEqual(40);
    panel.remove();
  });

  test('Wrap text is disabled in Width and height (lines never wrap there)', async () => {
    const panel = await openPanel(
      await addShape(TextResizing.AUTO_WIDTH_AND_HEIGHT)
    );
    const box = row(panel, 'Wrap text').querySelector('input')!;
    expect(box.disabled).toBe(true);
    panel.remove();
  });

  test.each([
    TextResizing.AUTO_HEIGHT,
    TextResizing.NONE,
    TextResizing.AUTO_WIDTH_AND_HEIGHT,
  ])(
    'typed text is centred in the shape while editing (mode %s)',
    async mode => {
      const shape = await addShape(mode);
      await edit(shape, 'abc');
      const richText = document.querySelector(
        'edgeless-shape-text-editor rich-text'
      )!;
      const span = richText.querySelector('v-text span')!;
      const box = richText.getBoundingClientRect();
      const text = span.getBoundingClientRect();
      const boxCenter = box.left + box.width / 2;
      const textCenter = text.left + text.width / 2;
      expect(Math.abs(boxCenter - textCenter)).toBeLessThan(3);
    },
    60_000
  );
});
