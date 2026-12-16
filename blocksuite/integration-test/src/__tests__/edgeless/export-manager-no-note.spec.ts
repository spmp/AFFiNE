import {
  CanvasRenderer,
  ExportManager,
} from '@blocksuite/affine/blocks/surface';
import { Bound } from '@blocksuite/global/gfx';
import {
  GfxControllerIdentifier,
  type GfxPrimitiveElementModel,
} from '@blocksuite/std/gfx';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { getDocRootBlock } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// ExportManager.edgelessToCanvas read its fill colour from the first
// rendered `.affine-block-children-container` (inside a note) and returned
// nothing when no note was rendered — so exporting a frame (or any area)
// away from every note silently produced no image.
describe('ExportManager.edgelessToCanvas without a rendered note', () => {
  beforeEach(async () => {
    const cleanup = await setupEditor('edgeless');
    return cleanup;
  });

  test('renders an area with only a shape in it', async () => {
    const service = getDocRootBlock(doc, editor, 'edgeless').service;
    const id = service.crud.addElement('shape', {
      shapeType: 'rect',
      xywh: '[50, 50, 100, 100]',
      index: service.generateIndex(),
    })!;
    await wait(200);
    const gfx = editor.std.get(GfxControllerIdentifier);
    const renderer = (
      gfx.surfaceComponent as unknown as {
        renderer: CanvasRenderer;
      }
    ).renderer;
    expect(renderer).toBeInstanceOf(CanvasRenderer);
    expect(
      editor.std.host.querySelector('.affine-block-children-container')
    ).toBeNull();

    const canvas = await editor.std
      .get(ExportManager)
      .edgelessToCanvas(
        renderer,
        new Bound(0, 0, 200, 200),
        gfx,
        [],
        [gfx.getElementById(id) as GfxPrimitiveElementModel]
      );
    expect(canvas).toBeInstanceOf(HTMLCanvasElement);
  });
});
