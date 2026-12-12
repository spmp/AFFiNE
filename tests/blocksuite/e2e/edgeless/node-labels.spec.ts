import { expect, type Page } from '@playwright/test';

import { edgelessCommonSetup } from '../utils/actions/edgeless.js';
import { test } from '../utils/playwright.js';

// E11 (diagram batch 2026-12): editing node labels with a real mouse and
// keyboard. With Node labels on, a selected shape shows a label handle beside
// each node; clicking one opens a text box there.

async function addLabelledRect(page: Page) {
  return page.evaluate(() => {
    const root = document.querySelector('affine-edgeless-root') as any;
    const id = root.service.crud.addElement('shape', {
      shapeType: 'rect',
      xywh: '[100, 100, 200, 100]',
      edgeNodes: 1,
      nodeLabelsEnabled: true,
    }) as string;
    root.gfx.selection.set({ elements: [id] });
    return id;
  });
}

async function shapeProps(page: Page, id: string) {
  return page.evaluate(id => {
    const root = document.querySelector('affine-edgeless-root') as any;
    const el = root.service.crud.getElementById(id);
    return el
      ? {
          nodeLabels: (el.nodeLabels ?? {}) as Record<string, string>,
          connectors: root.service.crud.getElementsByType('connector')
            .length as number,
        }
      : null;
  }, id);
}

const handle = (page: Page, key: string) =>
  page.locator(`.node-label-handle[data-key="${key}"]`);
const editor = (page: Page) => page.locator('textarea.node-label-editor');

test.describe('node labels', () => {
  test('click a label handle, type, Enter saves the label', async ({
    page,
  }) => {
    await edgelessCommonSetup(page);
    const id = await addLabelledRect(page);
    await expect(handle(page, '1.000,0.500')).toBeVisible();
    await handle(page, '1.000,0.500').click();
    await expect(editor(page)).toBeFocused();
    // letters are tool shortcuts and Backspace deletes the selection on the
    // canvas: in the label box they must only edit the text
    await page.keyboard.type('vtx');
    await page.keyboard.press('Backspace');
    await page.keyboard.type('in');
    await page.keyboard.press('Shift+Enter');
    await page.keyboard.type('2');
    await page.keyboard.press('Enter');
    await expect(editor(page)).toHaveCount(0);
    const props = await shapeProps(page, id);
    expect(props).not.toBeNull();
    expect(props!.nodeLabels['1.000,0.500']).toBe('vtin\n2');
    // clicking the handle didn't start a connector
    expect(props!.connectors).toBe(0);
  });

  test('label handles are faint like connector nodes, labelled or not', async ({
    page,
  }) => {
    await edgelessCommonSetup(page);
    await addLabelledRect(page);
    await handle(page, '1.000,0.500').click();
    await page.keyboard.type('x');
    await page.keyboard.press('Enter');
    await page.mouse.move(5, 5);
    for (const key of ['1.000,0.500', '0.500,0.000']) {
      const style = await handle(page, key).evaluate(el => {
        const cs = getComputedStyle(el);
        return { opacity: cs.opacity, background: cs.backgroundColor };
      });
      expect(Number(style.opacity)).toBeCloseTo(0.3);
      expect(style.background).toBe('rgb(255, 255, 255)');
    }
  });

  test('Escape cancels; clearing a label removes it', async ({ page }) => {
    await edgelessCommonSetup(page);
    const id = await addLabelledRect(page);
    await handle(page, '0.500,0.000').click();
    await page.keyboard.type('top');
    await page.keyboard.press('Enter');
    expect((await shapeProps(page, id))!.nodeLabels['0.500,0.000']).toBe('top');

    await handle(page, '0.500,0.000').click();
    await expect(editor(page)).toHaveValue('top');
    await page.keyboard.type('xx');
    await page.keyboard.press('Escape');
    expect((await shapeProps(page, id))!.nodeLabels['0.500,0.000']).toBe('top');

    await handle(page, '0.500,0.000').click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Enter');
    expect(
      (await shapeProps(page, id))!.nodeLabels['0.500,0.000']
    ).toBeUndefined();
  });

  test('no label handles when Node labels is off or nothing is selected', async ({
    page,
  }) => {
    await edgelessCommonSetup(page);
    const id = await addLabelledRect(page);
    await expect(handle(page, '1.000,0.500')).toBeVisible();
    await page.evaluate(id => {
      const root = document.querySelector('affine-edgeless-root') as any;
      root.service.crud.updateElement(id, { nodeLabelsEnabled: false });
    }, id);
    await expect(page.locator('.node-label-handle')).toHaveCount(0);
    await page.evaluate(id => {
      const root = document.querySelector('affine-edgeless-root') as any;
      root.service.crud.updateElement(id, { nodeLabelsEnabled: true });
      root.gfx.selection.set({ elements: [] });
    }, id);
    await expect(page.locator('.node-label-handle')).toHaveCount(0);
  });
});
