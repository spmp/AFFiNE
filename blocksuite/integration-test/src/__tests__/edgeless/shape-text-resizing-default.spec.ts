import type { EdgelessRootBlockComponent } from '@blocksuite/affine/blocks/root';
import type { ShapeElementModel} from '@blocksuite/affine/model';
import { TextResizing } from '@blocksuite/affine/model';
import { EditPropsStore } from '@blocksuite/affine/shared/services';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { getDocRootBlock } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// E1 (2026-12-10): whether a new shape grows to fit its text is a default
// in Settings -> Editor -> Shapes (stored with the other shape defaults)
// and per shape in the Properties panel ("Text resizing").
describe('shape text resizing default', () => {
  let service: EdgelessRootBlockComponent['service'];

  beforeEach(async () => {
    const cleanup = await setupEditor('edgeless');
    service = getDocRootBlock(doc, editor, 'edgeless').service;
    return cleanup;
  });

  function addRect() {
    const id = service.crud.addElement('shape', {
      shapeType: 'rect',
      xywh: '[0, 0, 100, 100]',
      index: service.generateIndex(),
    })!;
    return service.crud.getElementById(id) as ShapeElementModel;
  }

  test('a new shape grows with its text by default (auto height)', async () => {
    await wait();
    expect(addRect().textResizing).toBe(TextResizing.AUTO_HEIGHT);
  });

  test('a stored "do not resize" default applies to new shapes', async () => {
    editor.std
      .get(EditPropsStore)
      .recordLastProps('shape:rect', { textResizing: TextResizing.NONE });
    await wait();
    expect(addRect().textResizing).toBe(TextResizing.NONE);
  });
});
