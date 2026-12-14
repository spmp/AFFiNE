import type { EdgelessRootBlockComponent } from '@blocksuite/affine/blocks/root';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { addNote, getDocRootBlock } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// E14 (Jasper 2026-12-13): a Frame shown in a page draws its grid even when
// its Grid render option is off, which is the default.
describe('Frame in a page: grid (E14)', () => {
  let service: EdgelessRootBlockComponent['service'];
  let noteId = '';
  let frameId = '';

  beforeEach(async () => {
    const cleanup = await setupEditor('edgeless');
    service = getDocRootBlock(doc, editor, 'edgeless').service;
    noteId = addNote(doc, { index: service.generateIndex() });
    service.crud.addElement('shape', {
      type: 'rect',
      xywh: '[0, 0, 100, 100]',
      index: service.generateIndex(),
    });
    await wait(0);
    frameId = service.crud.addBlock(
      'affine:frame',
      { xywh: '[0, 0, 800, 200]', index: service.generateIndex() },
      service.surface.id
    );
    return cleanup;
  });

  async function embedFrame(props: Record<string, unknown> = {}) {
    const id = doc.addBlock(
      'affine:surface-ref',
      { reference: frameId, refFlavour: 'affine:frame', ...props },
      noteId
    );
    editor.mode = 'page';
    await wait(300);
    const ref = document.querySelector(
      `affine-surface-ref[data-block-id="${id}"]`
    ) as HTMLElement;
    expect(ref).toBeTruthy();
    const background = ref.querySelector(
      'affine-edgeless-root-preview .edgeless-background'
    ) as HTMLElement;
    expect(background).toBeTruthy();
    return { background };
  }

  const hasGrid = (el: Element) =>
    getComputedStyle(el).backgroundImage.includes('gradient');

  test('with default render options no grid is drawn', async () => {
    const { background } = await embedFrame();
    expect(hasGrid(background)).toBe(false);
  });

  test('with Grid on in the frame render options the grid is drawn', async () => {
    doc.updateBlock(doc.getBlock(frameId)!.model, {
      frameRenderOptions: { showGrid: true },
    });
    const { background } = await embedFrame();
    expect(hasGrid(background)).toBe(true);
  });
});
