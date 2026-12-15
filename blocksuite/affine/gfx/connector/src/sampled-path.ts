import { type IVec, PointLocation, Vec } from '@blocksuite/global/gfx';

/**
 * Arc and Bezier connectors (E6) are drawn as fine polylines: these sample
 * the curve between the connector's two ends.
 */

const MIN_SEGMENTS = 16;
const MAX_SEGMENTS = 128;
// About one segment per this many units of curve length.
const SEGMENT_LENGTH = 6;

function segmentsFor(length: number) {
  return Math.min(
    MAX_SEGMENTS,
    Math.max(MIN_SEGMENTS, Math.ceil(length / SEGMENT_LENGTH))
  );
}

/** Unit normal to the left of start -> end (up for a left-to-right line). */
function leftNormal(start: IVec, end: IVec): IVec {
  const d = Vec.dist(start, end);
  return [(end[1] - start[1]) / d, -(end[0] - start[0]) / d];
}

/**
 * The circular arc from `start` to `end` with radius `|radius|`, bulging to
 * the left of start -> end when `radius` is positive, to the right when
 * negative. A radius below half the distance between the ends is a half
 * circle; no radius means the distance between the ends.
 */
export function sampleArc(start: IVec, end: IVec, radius?: number): IVec[] {
  const d = Vec.dist(start, end);
  if (d < 1e-6) return [start, end];
  const side = (radius ?? 1) < 0 ? -1 : 1;
  const r = Math.max(Math.abs(radius ?? d), d / 2);
  const mid = Vec.lrp(start, end, 0.5);
  const bulge = Vec.mul(leftNormal(start, end), side);
  const h = Math.sqrt(Math.max(0, r * r - (d / 2) ** 2));
  const center = Vec.sub(mid, Vec.mul(bulge, h));

  const a0 = Math.atan2(start[1] - center[1], start[0] - center[0]);
  const a1 = Math.atan2(end[1] - center[1], end[0] - center[0]);
  let sweep = a1 - a0;
  while (sweep > Math.PI) sweep -= 2 * Math.PI;
  while (sweep <= -Math.PI) sweep += 2 * Math.PI;
  // The arc must pass the bulge side (decides a half circle's direction).
  const midAngle = a0 + sweep / 2;
  const midPoint: IVec = [
    center[0] + r * Math.cos(midAngle),
    center[1] + r * Math.sin(midAngle),
  ];
  if (Vec.dpr(Vec.sub(midPoint, mid), bulge) < 0) {
    sweep += sweep > 0 ? -2 * Math.PI : 2 * Math.PI;
  }

  const n = segmentsFor(Math.abs(sweep) * r);
  const points: IVec[] = [start];
  for (let i = 1; i < n; i++) {
    const a = a0 + (sweep * i) / n;
    points.push([center[0] + r * Math.cos(a), center[1] + r * Math.sin(a)]);
  }
  points.push(end);
  return points;
}

/** The default Bezier controls: a symmetric bulge to the left. */
export function defaultBezierControls(start: IVec, end: IVec): [IVec, IVec] {
  const d = Vec.dist(start, end);
  if (d < 1e-6)
    return [
      [0, 0],
      [0, 0],
    ];
  const along = Vec.mul(Vec.sub(end, start), 1 / 3);
  const up = Vec.mul(leftNormal(start, end), d / 4);
  return [Vec.add(along, up), Vec.sub(up, along)];
}

/** The absolute control points of a Bezier from `start` to `end`. */
export function bezierControlPoints(
  start: IVec,
  end: IVec,
  controls?: [IVec, IVec]
): [IVec, IVec] {
  const [c0, c1] = controls ?? defaultBezierControls(start, end);
  return [Vec.add(start, c0), Vec.add(end, c1)];
}

/**
 * The cubic Bezier from `start` to `end`; `controls` are offsets of its
 * control points from the start and from the end.
 */
export function sampleBezier(
  start: IVec,
  end: IVec,
  controls?: [IVec, IVec]
): IVec[] {
  const [c0, c1] = controls ?? defaultBezierControls(start, end);
  const p1 = Vec.add(start, c0);
  const p2 = Vec.add(end, c1);
  const length = Vec.dist(start, p1) + Vec.dist(p1, p2) + Vec.dist(p2, end);
  const n = segmentsFor(length);
  const points: IVec[] = [start];
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const u = 1 - t;
    const a = u * u * u;
    const b = 3 * u * u * t;
    const c = 3 * u * t * t;
    const e = t * t * t;
    points.push([
      a * start[0] + b * p1[0] + c * p2[0] + e * end[0],
      a * start[1] + b * p1[1] + c * p2[1] + e * end[1],
    ]);
  }
  points.push(end);
  return points;
}

export function toPointLocations(points: IVec[]) {
  return points.map(p => new PointLocation(p));
}
