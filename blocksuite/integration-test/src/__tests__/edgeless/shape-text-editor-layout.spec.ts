import { mountShapeTextEditor, ShapeTool } from '@blocksuite/affine/gfx/shape';
import { type ShapeElementModel, TextResizing } from '@blocksuite/affine/model';
import { EditPropsStore } from '@blocksuite/affine/shared/services';
import { GfxControllerIdentifier } from '@blocksuite/std/gfx';
import { userEvent } from '@vitest/browser/context';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { getDocRootBlock } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// 2026-12-10 (found testing E1/E2): with "Text resizing" None, the text
// editor was sized to its text (fit-content): typing showed one long
// left-anchored row, and the wrapped, centred layout appeared only after
// leaving the editor. And the "Resize shapes to fit text" default (E1)
// never reached shapes drawn with the shape tool.
describe('shape text editor layout', () => {
  beforeEach(async () => {
    const cleanup = await setupEditor('edgeless');
    return cleanup;
  });

  async function drawRect() {
    const gfx = editor.std.get(GfxControllerIdentifier);
    gfx.tool.setTool(ShapeTool, { shapeName: 'rect' as never });
    await wait();
    (gfx.tool.currentTool$.peek() as ShapeTool).click({
      point: { x: 300, y: 300 },
    } as never);
    await wait();
    return gfx.getElementById(
      gfx.selection.selectedIds[0]
    ) as ShapeElementModel;
  }

  async function typeInto(shape: ShapeElementModel) {
    mountShapeTextEditor(shape, getDocRootBlock(doc, editor, 'edgeless'));
    await wait(200);
    await userEvent.keyboard(
      'one two three four five six seven eight nine ten eleven'
    );
    await wait(300);
    return document.querySelector('edgeless-shape-text-editor rich-text')!;
  }

  test.each([TextResizing.AUTO_HEIGHT, TextResizing.NONE])(
    'while typing, the editor is as wide as the shape (text resizing %s)',
    async textResizing => {
      const shape = await drawRect();
      editor.std
        .get(GfxControllerIdentifier)
        .surface!.updateElement(shape.id, { textResizing });
      await wait();
      const richText = await typeInto(shape);
      const zoom = editor.std.get(GfxControllerIdentifier).viewport.zoom;
      expect(Math.round(richText.getBoundingClientRect().width)).toBe(
        Math.round(shape.w * zoom)
      );
    },
    60_000
  );

  test('a shape drawn with the tool takes the "Resize shapes to fit text" default', async () => {
    editor.std
      .get(EditPropsStore)
      .recordLastProps('shape:rect', { textResizing: TextResizing.NONE });
    await wait();
    expect((await drawRect()).textResizing).toBe(TextResizing.NONE);
  });
});
