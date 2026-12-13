import type {
  Connection,
  ConnectorElementModel,
} from '@blocksuite/affine-model';
import { Bound, type IVec } from '@blocksuite/global/gfx';
import type { GfxModel } from '@blocksuite/std/gfx';

import type { SurfaceBlockModel } from '../surface-model';
import { isConnectable } from './query';

function endPosition(
  connector: ConnectorElementModel,
  end: 'source' | 'target',
  element: GfxModel
): IVec {
  const path = connector.absolutePath;
  if (path.length >= 2) {
    const p = end === 'source' ? path[0] : path[path.length - 1];
    return [p[0], p[1]];
  }
  const { x, y, w, h } = Bound.deserialize(element.xywh);
  const [px, py] = connector[end].position ?? [0.5, 0.5];
  return [x + w * px, y + h * py];
}

/**
 * `elements` plus the connectors to delete with them. A connector whose
 * "Delete with object" is off (E13) is kept; its end on a deleted element
 * floats where it was.
 */
export function withConnectedConnectors(
  surface: SurfaceBlockModel,
  elements: GfxModel[]
): Set<GfxModel> {
  const set = new Set<GfxModel>(elements);
  const deleted = new Map(elements.map(e => [e.id, e]));
  const kept = new Set<ConnectorElementModel>();

  elements.forEach(element => {
    if (!isConnectable(element)) return;
    (surface.getConnectors(element.id) as ConnectorElementModel[]).forEach(
      connector => {
        if (set.has(connector)) return;
        if (connector.deleteWithObject === false) kept.add(connector);
        else set.add(connector);
      }
    );
  });

  kept.forEach(connector => {
    if (set.has(connector)) return;
    const update: Partial<Record<'source' | 'target', Connection>> = {};
    for (const end of ['source', 'target'] as const) {
      const element = connector[end].id && deleted.get(connector[end].id);
      if (element) {
        update[end] = { position: endPosition(connector, end, element) };
      }
    }
    surface.updateElement(connector.id, update);
  });

  return set;
}
