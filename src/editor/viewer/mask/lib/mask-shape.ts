import type { Point } from "../../types/scene";
import type { MaskGrip, MaskMotion, MaskShape, PathSpot, TangentSide } from "../types/mask";

const SAMPLES = 32;
const REFINEMENTS = 12;
export const MIN_POINTS = 3;

const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1]];
const apart = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function segmentCount({ vertices, closed }: MaskShape) {
  return closed ? vertices.length : Math.max(0, vertices.length - 1);
}

function segment(shape: MaskShape, index: number): [Point, Point, Point, Point] {
  const next = (index + 1) % shape.vertices.length;
  const start = shape.vertices[index];
  const end = shape.vertices[next];
  return [start, add(start, shape.out_tangents[index] ?? [0, 0]), add(end, shape.in_tangents[next] ?? [0, 0]), end];
}

function pointAt([a, b, c, d]: ReturnType<typeof segment>, t: number): Point {
  const u = 1 - t;
  const mix = (axis: 0 | 1) => u ** 3 * a[axis] + 3 * u * u * t * b[axis] + 3 * u * t * t * c[axis] + t ** 3 * d[axis];
  return [mix(0), mix(1)];
}

export function outline(shape: MaskShape, project: (point: Point) => Point) {
  if (!shape.vertices.length) return "";
  const points = Array.from({ length: segmentCount(shape) }, (_, index) => segment(shape, index).slice(1).map((point) => project(point).join(" ")).join(" "));
  return `M${project(shape.vertices[0]).join(" ")}${points.map((curve) => `C${curve}`).join("")}${shape.closed ? "Z" : ""}`;
}

function nearestOnSegment(curve: ReturnType<typeof segment>, index: number, point: Point): PathSpot {
  const distance = (t: number) => apart(pointAt(curve, t), point);
  const spot = { segment: index, t: 0, distance: distance(0) };
  const consider = (t: number) => {
    const next = distance(t);
    if (next < spot.distance) Object.assign(spot, { t, distance: next });
  };
  for (let step = 1; step <= SAMPLES; step++) consider(step / SAMPLES);
  for (let round = 1; round <= REFINEMENTS; round++) {
    const reach = 1 / SAMPLES / 2 ** round;
    const middle = spot.t;
    consider(Math.max(0, middle - reach));
    consider(Math.min(1, middle + reach));
  }
  return spot;
}

export function nearestSpot(shape: MaskShape, point: Point): PathSpot | null {
  const spots = Array.from({ length: segmentCount(shape) }, (_, index) => nearestOnSegment(segment(shape, index), index, point));
  return spots.reduce<PathSpot | null>((best, spot) => !best || spot.distance < best.distance ? spot : best, null);
}

export function shapeBounds({ vertices }: MaskShape) {
  const xs = vertices.map(([x]) => x);
  const ys = vertices.map(([, y]) => y);
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
}

function translation({ from, to, shift }: MaskMotion): Point {
  const delta: Point = [to[0] - from[0], to[1] - from[1]];
  if (shift) delta[Math.abs(delta[0]) > Math.abs(delta[1]) ? 1 : 0] = 0;
  return delta;
}

function withTangent(shape: MaskShape, index: number, side: TangentSide, tangent: Point, single: boolean): MaskShape {
  const own = side === "in" ? "in_tangents" : "out_tangents";
  const other = side === "in" ? "out_tangents" : "in_tangents";
  const length = Math.hypot(...tangent);
  const kept = Math.hypot(...(shape[other][index] ?? [0, 0])) || length;
  const mirrored: Point = length > 0 ? [-tangent[0] / length * kept, -tangent[1] / length * kept] : [0, 0];
  const replace = (points: Point[], value: Point) => points.map((point, at) => at === index ? value : point);
  return { ...shape, [own]: replace(shape[own], tangent), ...(single ? {} : { [other]: replace(shape[other], mirrored) }) };
}

function scaled(shape: MaskShape, corner: Point, anchor: Point, { from, to, shift }: MaskMotion): MaskShape {
  const target = add(corner, [to[0] - from[0], to[1] - from[1]]);
  const span: Point = [corner[0] - anchor[0], corner[1] - anchor[1]];
  const reach: Point = [target[0] - anchor[0], target[1] - anchor[1]];
  const length = span[0] ** 2 + span[1] ** 2;
  const uniform = length > 0 ? (span[0] * reach[0] + span[1] * reach[1]) / length : 1;
  const factor: Point = shift ? [span[0] ? reach[0] / span[0] : 1, span[1] ? reach[1] / span[1] : 1] : [uniform, uniform];
  const stretch = (points: Point[]) => points.map(([x, y]): Point => [x * factor[0], y * factor[1]]);
  return { ...shape, in_tangents: stretch(shape.in_tangents), out_tangents: stretch(shape.out_tangents),
    vertices: shape.vertices.map(([x, y]): Point => [anchor[0] + (x - anchor[0]) * factor[0], anchor[1] + (y - anchor[1]) * factor[1]]) };
}

export function reshape(shape: MaskShape, grip: MaskGrip, motion: MaskMotion): MaskShape {
  if (grip.kind === "feather") return shape;
  if (grip.kind === "scale") return scaled(shape, grip.corner, grip.anchor, motion);
  if (grip.kind === "tangent") {
    const start = (grip.side === "in" ? shape.in_tangents : shape.out_tangents)[grip.index] ?? [0, 0];
    return withTangent(shape, grip.index, grip.side, add(start, translation(motion)), motion.alt);
  }
  const delta = translation(motion);
  const moves = (index: number) => grip.kind !== "points" || grip.indexes.includes(index);
  return { ...shape, vertices: shape.vertices.map((point, index) => moves(index) ? add(point, delta) : point) };
}

export function softer([x, y]: Point, delta: number): Point {
  return [Math.max(0, x + delta), Math.max(0, y + delta)];
}
