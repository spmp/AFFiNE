import { getFontString, measureTextInDOM } from '@blocksuite/affine-gfx-text';
import type {
  LocalShapeElementModel,
  ShapeElementModel,
} from '@blocksuite/affine-model';
import { createIdentifier } from '@blocksuite/global/di';
import type { IVec } from '@blocksuite/global/gfx';
import type { ExtensionType } from '@blocksuite/store';

/**
 * Labels on a shape's connector nodes (E11).
 *
 * The nodes themselves are computed by the connector package (which depends
 * on this one), so it provides them through `ShapeNodeLayoutIdentifier`.
 */

/** A connector node of a shape, in model coordinates. */
export type ShapeNode = {
  /** Stable key of the node's relative location, see `nodeLabelKey`. */
  key: string;
  /** Where the node sits on the drawn outline. */
  point: IVec;
  /** Unit vector pointing out of the shape at the node. */
  normal: IVec;
};

export type ShapeNodeLayout = {
  nodes(model: ShapeElementModel | LocalShapeElementModel): ShapeNode[];
};

export const ShapeNodeLayoutIdentifier = createIdentifier<ShapeNodeLayout>(
  'AffineShapeNodeLayout'
);

export function ShapeNodeLayoutExtension(
  layout: ShapeNodeLayout
): ExtensionType {
  return {
    setup: di => {
      di.addImpl(ShapeNodeLayoutIdentifier, () => layout);
    },
  };
}

export const nodeLabelKey = ([x, y]: IVec) => `${x.toFixed(3)},${y.toFixed(3)}`;

export const parseNodeLabelKey = (key: string): IVec => {
  const [x, y] = key.split(',').map(Number);
  return [x, y];
};

/** Default model units between a node and its label. */
export const NODE_LABEL_GAP = 6;

/**
 * The font a shape's node labels are written in: their own family and size
 * when set, else the shape's family at a size below its own text.
 */
export function nodeLabelTextStyle(
  model: ShapeElementModel | LocalShapeElementModel
) {
  const shape = model as ShapeElementModel;
  return {
    fontFamily: shape.nodeLabelFontFamily ?? model.fontFamily,
    fontSize:
      shape.nodeLabelFontSize ?? Math.max(10, Math.round(model.fontSize * 0.6)),
    fontWeight: model.fontWeight,
    fontStyle: model.fontStyle,
  };
}

export type NodeLabelLayout = {
  key: string;
  lines: string[];
  /** The label's anchor, in model coordinates. */
  x: number;
  y: number;
  /** Rotation about the anchor, radians. */
  angle: number;
  align: 'left' | 'center' | 'right';
  vertical: 'top' | 'middle' | 'bottom';
};

/** Beyond this, a direction counts as leaning to that side. */
const LEAN = 0.38;

/**
 * Where and how each label of a shape is drawn. Horizontal labels grow away
 * from the node on the label side; perpendicular ones run along the normal,
 * turned so they never read upside down.
 */
export function layoutNodeLabels(
  model: ShapeElementModel | LocalShapeElementModel,
  nodes: ShapeNode[]
): NodeLabelLayout[] {
  const shape = model as ShapeElementModel;
  if (!shape.nodeLabelsEnabled || !shape.nodeLabels) return [];
  const labels = shape.nodeLabels;
  const sign = shape.nodeLabelPlacement === 'outside' ? 1 : -1;
  const perpendicular = shape.nodeLabelOrientation !== 'horizontal';
  const gap = shape.nodeLabelGap ?? NODE_LABEL_GAP;

  const result: NodeLabelLayout[] = [];
  for (const node of nodes) {
    const text = labels[node.key];
    if (!text) continue;
    const dir: IVec = [node.normal[0] * sign, node.normal[1] * sign];
    const x = node.point[0] + dir[0] * gap;
    const y = node.point[1] + dir[1] * gap;
    const lines = text.split('\n');

    if (perpendicular) {
      const readsBackwards = dir[0] < -1e-6;
      const angle = Math.atan2(dir[1], dir[0]) + (readsBackwards ? Math.PI : 0);
      result.push({
        key: node.key,
        lines,
        x,
        y,
        angle: Math.atan2(Math.sin(angle), Math.cos(angle)),
        align: readsBackwards ? 'right' : 'left',
        vertical: 'middle',
      });
      continue;
    }

    result.push({
      key: node.key,
      lines,
      x,
      y,
      angle: 0,
      align: dir[0] > LEAN ? 'left' : dir[0] < -LEAN ? 'right' : 'center',
      vertical: dir[1] > LEAN ? 'top' : dir[1] < -LEAN ? 'bottom' : 'middle',
    });
  }
  return result;
}

/** Draws a shape's node labels; `matrix` maps model coordinates. */
export function renderNodeLabels(
  model: ShapeElementModel | LocalShapeElementModel,
  ctx: CanvasRenderingContext2D,
  matrix: DOMMatrix,
  nodes: ShapeNode[],
  color: string
) {
  const labels = layoutNodeLabels(model, nodes);
  if (labels.length === 0) return;

  const { fontFamily, fontWeight, fontStyle, fontSize } =
    nodeLabelTextStyle(model);
  const { lineHeight } = measureTextInDOM(fontFamily, fontSize, fontWeight);

  ctx.save();
  ctx.font = getFontString({ fontFamily, fontWeight, fontStyle, fontSize });
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';
  for (const label of labels) {
    const height = label.lines.length * lineHeight;
    const top =
      label.vertical === 'top'
        ? 0
        : label.vertical === 'bottom'
          ? -height
          : -height / 2;
    ctx.setTransform(
      matrix.translate(label.x, label.y).rotate((label.angle * 180) / Math.PI)
    );
    ctx.textAlign = label.align;
    label.lines.forEach((line, i) => {
      ctx.fillText(line, 0, top + i * lineHeight);
    });
  }
  ctx.restore();
}
