import type { EdgelessRootBlockComponent } from '@blocksuite/affine/blocks/root';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { getDocRootBlock } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// F-50 (2026-12-10): the Properties panel's colour rows used the browser's
// native colour input, unlike every toolbar colour control. A row now uses
// the same palette + custom picker as a single-colour toolbar control
// (pen, connector).
describe('Properties panel colour rows', () => {
  let service: EdgelessRootBlockComponent['service'];

  beforeEach(async () => {
    const cleanup = await setupEditor('edgeless');
    service = getDocRootBlock(doc, editor, 'edgeless').service;
    return cleanup;
  });

  async function mountPanelForShape() {
    const id = service.crud.addElement('shape', {
      type: 'rect',
      xywh: '[0, 0, 100, 100]',
      index: service.generateIndex(),
    })!;
    await wait();
    const model = service.crud.getElementById(id)!;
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
    return { panel, id };
  }

  test('colour rows use the toolbar colour picker, not a native input', async () => {
    const { panel } = await mountPanelForShape();
    const root = panel.shadowRoot!;
    expect(root.querySelector('input[type="color"]')).toBeNull();
    const pickers = root.querySelectorAll('edgeless-color-picker-button');
    // Fill, gradient end and stroke at least.
    expect(pickers.length).toBeGreaterThanOrEqual(3);
    panel.remove();
  });

  test('a row shows a square swatch (not the toolbar circle) that opens the picker', async () => {
    const { panel } = await mountPanelForShape();
    const picker = panel.shadowRoot!.querySelector<HTMLElement>(
      'edgeless-color-picker-button[aria-label="Stroke"]'
    )!;
    // The trigger renders inside the menu button's own shadow root.
    const root =
      picker.shadowRoot!.querySelector('editor-menu-button')!.shadowRoot!;
    const swatch = root.querySelector<HTMLElement>('.square-swatch')!;
    expect(swatch).toBeTruthy();
    expect(root.querySelector('edgeless-color-button')).toBeNull();

    // Left-aligned in the value column, like the other controls.
    const row = picker.closest('.property-row')!;
    const label = row.querySelector('.property-label')!;
    const columnStart =
      label.getBoundingClientRect().left +
      parseFloat(getComputedStyle(row).gridTemplateColumns) +
      parseFloat(getComputedStyle(row).columnGap);
    expect(swatch.getBoundingClientRect().left - columnStart).toBeLessThan(10);
    panel.remove();
  });

  test('picking a palette colour in a row updates the element', async () => {
    const { panel, id } = await mountPanelForShape();
    const picker = [
      ...panel.shadowRoot!.querySelectorAll<
        HTMLElement & { pick: (e: unknown) => void }
      >('edgeless-color-picker-button'),
    ].find(el => el.getAttribute('aria-label') === 'Stroke')!;
    expect(picker).toBeTruthy();

    picker.pick({ type: 'pick', detail: { key: 'Red', value: '#ff0000' } });
    await wait();

    const model = service.crud.getElementById(id) as unknown as {
      strokeColor: unknown;
    };
    expect(model.strokeColor).toBe('#ff0000');
    panel.remove();
  });
});
