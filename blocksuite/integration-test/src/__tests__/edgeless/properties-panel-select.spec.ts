import type { EdgelessRootBlockComponent } from '@blocksuite/affine/blocks/root';
import { type ShapeElementModel, TextResizing } from '@blocksuite/affine/model';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { getDocRootBlock } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// 2026-12-11: a freshly opened Properties panel showed the first option of
// every select (e.g. Text resizing "None") instead of the element's value:
// the select's value was set before its options existed.
describe('Properties panel selects', () => {
  let service: EdgelessRootBlockComponent['service'];

  beforeEach(async () => {
    const cleanup = await setupEditor('edgeless');
    service = getDocRootBlock(doc, editor, 'edgeless').service;
    return cleanup;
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

  const selectFor = (panel: HTMLElement, label: string) =>
    [...panel.shadowRoot!.querySelectorAll('.property-row')]
      .find(r => r.querySelector('.property-label')?.textContent === label)!
      .querySelector('select')!;

  test('a newly opened panel shows the shape text resizing', async () => {
    const id = service.crud.addElement('shape', {
      shapeType: 'rect',
      xywh: '[0, 0, 100, 100]',
      textResizing: TextResizing.AUTO_HEIGHT,
      index: service.generateIndex(),
    })!;
    await wait();
    const panel = await openPanel(
      service.crud.getElementById(id) as ShapeElementModel
    );
    expect(selectFor(panel, 'Text resizing').value).toBe(
      String(TextResizing.AUTO_HEIGHT)
    );
    panel.remove();
  });
});
