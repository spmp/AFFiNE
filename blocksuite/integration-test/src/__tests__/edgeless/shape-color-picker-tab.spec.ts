import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { setupEditor } from '../utils/setup.js';

// The parts of <edgeless-shape-color-picker> these tests use (the class is
// not exported from @blocksuite/affine).
type EdgelessShapeColorPicker = HTMLElement & {
  payload: Record<string, unknown>;
  menuButton: { show(): void; hide(): void };
  renderRoot: ShadowRoot;
  updateComplete: Promise<boolean>;
};

// Prod, 2026-12-10: after the custom colour (spectrum) picker had been
// used once, the toolbar's Color menu always opened small, on the
// spectrum, with the stroke width, stroke and fill sections gone. The
// picker remembered its tab across menus; upstream returns to the normal
// tab whenever the menu closes.
describe('shape color picker menu', () => {
  beforeEach(async () => {
    const cleanup = await setupEditor('edgeless');
    return cleanup;
  });

  async function mountPicker() {
    const picker = document.createElement(
      'edgeless-shape-color-picker'
    ) as EdgelessShapeColorPicker;
    picker.payload = {
      fillColor: '#ffffff',
      strokeColor: '#000000',
      strokeWidth: 4,
      strokeStyle: 'solid',
      originalFillColor: '#ffffff',
      originalStrokeColor: '#000000',
      theme: 'light',
      enableCustomColor: true,
    };
    document.body.append(picker);
    await picker.updateComplete;
    await wait();
    return picker;
  }

  const shown = (picker: EdgelessShapeColorPicker) => ({
    normal: !!picker.renderRoot.querySelector('edgeless-line-styles-panel'),
    custom: !!picker.renderRoot.querySelector('edgeless-color-picker.custom'),
  });

  async function openCustomThenClose(picker: EdgelessShapeColorPicker) {
    picker.menuButton.show();
    await wait();
    // Absent when an earlier picker's tab leaked into this one (the bug).
    picker.renderRoot
      .querySelector<HTMLElement>('edgeless-color-custom-button')
      ?.click();
    await picker.updateComplete;
    expect(shown(picker)).toEqual({ normal: false, custom: true });
    picker.menuButton.hide();
    await wait();
  }

  test('reopening the same menu shows the normal sections', async () => {
    const picker = await mountPicker();
    await openCustomThenClose(picker);

    picker.menuButton.show();
    await picker.updateComplete;
    await wait();
    expect(shown(picker)).toEqual({ normal: true, custom: false });
    picker.remove();
  });

  test('the next shape menu opens on the normal sections', async () => {
    const first = await mountPicker();
    await openCustomThenClose(first);
    first.remove();

    const next = await mountPicker();
    next.menuButton.show();
    await wait();
    expect(shown(next)).toEqual({ normal: true, custom: false });
    next.remove();
  });
});
