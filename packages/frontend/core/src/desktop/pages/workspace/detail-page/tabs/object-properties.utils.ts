import {
  ConnectorElementModel,
  FrameBlockModel,
  NoteBlockModel,
  ShapeElementModel,
} from '@blocksuite/affine/model';

/** Whether the right-hand Properties panel has a section for this object. */
export function hasObjectProperties(model: unknown): boolean {
  return (
    model instanceof ShapeElementModel ||
    model instanceof ConnectorElementModel ||
    model instanceof NoteBlockModel ||
    model instanceof FrameBlockModel
  );
}
