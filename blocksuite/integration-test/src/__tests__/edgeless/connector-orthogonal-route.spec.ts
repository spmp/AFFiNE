import type { EdgelessRootBlockComponent } from '@blocksuite/affine/blocks/root';
import {
  type ConnectorElementModel,
  ConnectorMode,
} from '@blocksuite/affine/model';
import { beforeEach, describe, expect, test } from 'vitest';

import { wait } from '../utils/common.js';
import { getDocRootBlock } from '../utils/edgeless.js';
import { setupEditor } from '../utils/setup.js';

// 2026-12-11 (testing.aorangi.cool, page with many lines): loading threw
// "Failed to get line intersections for getNextPoint" from orthogonal
// routing, for an end whose position lies just outside its element's
// bound; the connector got no path and the error escaped the watcher.
describe('orthogonal connector routing', () => {
  let service: EdgelessRootBlockComponent['service'];

  beforeEach(async () => {
    const cleanup = await setupEditor('edgeless');
    service = getDocRootBlock(doc, editor, 'edgeless').service;
    return cleanup;
  });

  test.each([[[1.02, 0.5]], [[0.3, -0.02]], [[1.0000001, 0.4]]])(
    'routes an end positioned just outside its shape (%j)',
    async pos => {
      const errors: string[] = [];
      const onError = (e: ErrorEvent) => errors.push(e.message);
      window.addEventListener('error', onError);
      const a = service.crud.addElement('shape', {
        shapeType: 'rect',
        xywh: '[0, 0, 100, 100]',
        index: service.generateIndex(),
      })!;
      const b = service.crud.addElement('shape', {
        shapeType: 'rect',
        xywh: '[300, 200, 100, 100]',
        index: service.generateIndex(),
      })!;
      const id = service.crud.addElement('connector', {
        mode: ConnectorMode.Orthogonal,
        source: { id: a, position: pos },
        target: { id: b, position: [0, 0.5] },
        index: service.generateIndex(),
      })!;
      await wait();
      window.removeEventListener('error', onError);

      const connector = service.crud.getElementById(
        id
      ) as ConnectorElementModel;
      expect(errors).toEqual([]);
      expect(connector.absolutePath.length).toBeGreaterThan(1);
    }
  );
});
