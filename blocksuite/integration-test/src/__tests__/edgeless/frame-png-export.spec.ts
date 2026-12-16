import { buildFramePngPayload } from '@blocksuite/affine/blocks/frame';
import type { EdgelessRootBlockComponent } from '@blocksuite/affine/blocks/root';
import type { FrameBlockModel } from '@blocksuite/affine/model';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { getDocRootBlock } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// pr/14 regression (Jasper 2026-12-15): "Export Frame PNG" and copying a
// frame stopped working, with nothing in the console.
describe('Frame PNG export (pr/14)', () => {
  let service: EdgelessRootBlockComponent['service'];

  beforeEach(async () => {
    const cleanup = await setupEditor('edgeless');
    service = getDocRootBlock(doc, editor, 'edgeless').service;
    return cleanup;
  });

  test('a frame with a shape exports to a PNG', async () => {
    service.crud.addElement('shape', {
      shapeType: 'rect',
      xywh: '[50, 50, 100, 100]',
      index: service.generateIndex(),
    });
    const id = service.crud.addBlock(
      'affine:frame',
      { xywh: '[0, 0, 400, 300]', index: service.generateIndex() },
      service.surface.id
    );
    await wait(200);
    const frame = doc.getBlock(id)!.model as FrameBlockModel;
    const errors: string[] = [];
    const payload = await buildFramePngPayload(
      editor.std,
      frame,
      undefined,
      undefined,
      m => errors.push(m)
    );
    expect(errors).toEqual([]);
    expect(payload).not.toBeNull();
    expect(payload!.blob.size).toBeGreaterThan(100);
  });
});
