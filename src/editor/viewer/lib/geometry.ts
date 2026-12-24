import { followsAny } from "./layer-ancestry";
import { spaceDraft } from "./space-draft";
import type { LayerLink } from "../types/layer-link";
import type { CanvasGesture, Matrix, Point, SnapGuides, TransformDraft, TransformMotion, ViewerLayer } from "../types/scene";

export const IDENTITY: Matrix = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

export function applyMatrix(m: Matrix, p: Point): Point {
  const w = m[2][0] * p[0] + m[2][1] * p[1] + m[2][2];
  return [(m[0][0] * p[0] + m[0][1] * p[1] + m[0][2]) / w, (m[1][0] * p[0] + m[1][1] * p[1] + m[1][2]) / w];
}

export function inverseMatrix(m: Matrix): Matrix | null {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  if (Math.abs(det) < 1e-12) return null;
  return [[(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det],
    [(f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det],
    [(d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det]];
}

export function pointInQuad(p: Point, quad: ViewerLayer["quad"]): boolean {
  let sign = 0;
  let area = 0;
  for (let i = 0; i < 4; i++) {
    const a = quad[i], b = quad[(i + 1) % 4];
    area += a[0] * b[1] - b[0] * a[1];
    const cross = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    if (Math.abs(cross) < 1e-8) continue;
    if (sign && Math.sign(cross) !== sign) return false;
    sign = Math.sign(cross);
  }
  return Math.abs(area) > 1e-8;
}

export function hitLayer(layers: ViewerLayer[], point: Point, selected: number[], cycle = false): ViewerLayer | undefined {
  const hits = layers.filter((layer) => !layer.locked && pointInQuad(point, layer.quad));
  if (cycle) {
    const current = hits.findIndex((layer) => selected.includes(layer.id));
    return hits[(current + 1) % hits.length];
  }
  return hits.find((layer) => selected.includes(layer.id)) ?? hits[0];
}

export function boxFromPoints(points: Point[]): [number, number, number, number] {
  return [Math.min(...points.map((p) => p[0])), Math.min(...points.map((p) => p[1])),
    Math.max(...points.map((p) => p[0])), Math.max(...points.map((p) => p[1]))];
}

export function drawBox(start: Point, end: Point, square: boolean): [number, number, number, number] {
  const delta: Point = [end[0] - start[0], end[1] - start[1]];
  if (square) {
    const size = Math.max(Math.abs(delta[0]), Math.abs(delta[1]));
    delta[0] = (Math.sign(delta[0]) || 1) * size;
    delta[1] = (Math.sign(delta[1]) || 1) * size;
  }
  return [Math.min(start[0], start[0] + delta[0]), Math.min(start[1], start[1] + delta[1]), Math.abs(delta[0]), Math.abs(delta[1])];
}

export function nearestCorner(quad: ViewerLayer["quad"], point: Point): Point {
  const distance = (corner: Point) => Math.hypot(corner[0] - point[0], corner[1] - point[1]);
  return quad.reduce((nearest, corner) => distance(corner) < distance(nearest) ? corner : nearest);
}

export function moveDelta(gesture: TransformMotion): Point {
  const delta: Point = [gesture.current[0] - gesture.start[0], gesture.current[1] - gesture.start[1]];
  if (gesture.shift) delta[Math.abs(delta[0]) > Math.abs(delta[1]) ? 1 : 0] = 0;
  return delta;
}

export function transformDraft(layer: ViewerLayer, gesture: TransformMotion, delta = moveDelta(gesture)): TransformDraft {
  if (layer.space) return spaceDraft(layer, layer.space, gesture, delta);
  const position: ViewerLayer["position"] = [...layer.position];
  const scale: ViewerLayer["scale"] = [...layer.scale];
  let rotation = layer.rotation;
  const anchor: Point = [layer.anchor[0], layer.anchor[1]];
  const parentInverse = inverseMatrix(layer.parentMatrix) ?? IDENTITY;
  const localInverse = inverseMatrix(layer.matrix) ?? IDENTITY;
  let project = (point: Point) => applyMatrix(layer.matrix, point);
  if (gesture.mode === "move") {
    const p = applyMatrix(parentInverse, delta), zero = applyMatrix(parentInverse, [0, 0]);
    position[0] += p[0] - zero[0]; position[1] += p[1] - zero[1];
    project = (point) => { const p = applyMatrix(layer.matrix, point); return [p[0] + delta[0], p[1] + delta[1]]; };
  }
  if (gesture.mode === "scale") {
    const start = applyMatrix(localInverse, gesture.start), current = applyMatrix(localInverse, gesture.current);
    const a: Point = [start[0] - anchor[0], start[1] - anchor[1]], b: Point = [current[0] - anchor[0], current[1] - anchor[1]];
    const ratio: Point = [Math.abs(a[0]) > 1e-6 ? b[0] / a[0] : 1, Math.abs(a[1]) > 1e-6 ? b[1] / a[1] : 1];
    if (!gesture.shift) {
      const length = a[0] ** 2 + a[1] ** 2;
      const uniform = length > 1e-6 ? (a[0] * b[0] + a[1] * b[1]) / length : 1;
      ratio[0] = uniform; ratio[1] = uniform;
    }
    scale[0] *= ratio[0]; scale[1] *= ratio[1];
    project = (p) => applyMatrix(layer.matrix, [anchor[0] + (p[0] - anchor[0]) * ratio[0], anchor[1] + (p[1] - anchor[1]) * ratio[1]]);
  }
  if (gesture.mode === "rotate") {
    const start = applyMatrix(parentInverse, gesture.start), current = applyMatrix(parentInverse, gesture.current);
    const angle = (p: Point) => Math.atan2(p[1] - position[1], p[0] - position[0]);
    const turn = ((angle(current) - angle(start)) * 180 / Math.PI + 540) % 360 - 180;
    rotation += turn;
    if (gesture.shift) rotation = Math.round(rotation / 15) * 15;
    const rad = (rotation - layer.rotation) * Math.PI / 180, c = Math.cos(rad), s = Math.sin(rad);
    project = (p) => {
      const q = applyMatrix(parentInverse, applyMatrix(layer.matrix, p));
      const x = q[0] - position[0], y = q[1] - position[1];
      return applyMatrix(layer.parentMatrix, [position[0] + c * x - s * y, position[1] + s * x + c * y]);
    };
  }
  const quad = layer.quad.map((p) => project(applyMatrix(localInverse, p)));
  const origin = project([0, 0]), x = project([1, 0]), y = project([0, 1]);
  const matrix: Matrix = [[x[0] - origin[0], y[0] - origin[0], origin[0]], [x[1] - origin[1], y[1] - origin[1], origin[1]], [0, 0, 1]];
  return { layer, position, scale, rotation, matrix, quad: [quad[0], quad[1], quad[2], quad[3]] };
}

export function snapMove(gesture: CanvasGesture, scene: ViewerLayer[], width: number, height: number, threshold: number, hierarchy: readonly LayerLink[] = scene) {
  const delta = moveDelta(gesture);
  const guides: SnapGuides = {};
  if (!gesture.layers.length) return { delta, guides };
  const bounds = boxFromPoints(gesture.layers.flatMap((layer) => layer.quad));
  const follows = followsAny(new Set(gesture.layers.map((layer) => layer.id)), hierarchy);
  const targets = scene.filter((layer) => !gesture.selection.includes(layer.id) && !follows(layer)).map((layer) => boxFromPoints(layer.quad));
  targets.push([0, 0, width, height]);
  for (const axis of [0, 1]) {
    if (gesture.shift && delta[axis] === 0) continue;
    const source = [bounds[axis], (bounds[axis] + bounds[axis + 2]) / 2, bounds[axis + 2]];
    let best = threshold;
    for (const target of targets) for (const line of [target[axis], (target[axis] + target[axis + 2]) / 2, target[axis + 2]]) {
      for (const point of source) {
        const distance = line - point - delta[axis];
        if (Math.abs(distance) >= best) continue;
        best = Math.abs(distance);
        guides[axis === 0 ? "x" : "y"] = line;
      }
    }
    const line = guides[axis === 0 ? "x" : "y"];
    if (line !== undefined) {
      const nearest = source.reduce((a, b) => Math.abs(line - a - delta[axis]) < Math.abs(line - b - delta[axis]) ? a : b);
      delta[axis] = line - nearest;
    }
  }
  return { delta, guides };
}

export function transformBatch(comp: number, time: number, drafts: TransformDraft[], mode: CanvasGesture["mode"], selection: number[], hierarchy: readonly LayerLink[] = []) {
  const follows = followsAny(new Set(drafts.map((draft) => draft.layer.id)), hierarchy);
  const steps: { command: string; params: Record<string, unknown> }[] = [{ command: "layer.select", params: { comp, layers: selection } }];
  for (const draft of drafts) {
    if (mode === "move" && follows(draft.layer)) continue;
    const base = { comp, layer: draft.layer.id, time, timeBase: "comp" };
    const set = (path: string, value: unknown) => steps.push({ command: "prop.set", params: { ...base, path, value } });
    if (mode === "move" && draft.layer.separated) {
      set("transform/positionX", draft.position[0]); set("transform/positionY", draft.position[1]);
      if (draft.layer.space) set("transform/positionZ", draft.position[2]);
    } else if (mode === "move") set("transform/position", draft.position);
    if (mode === "scale") set("transform/scale", draft.scale);
    if (mode === "rotate") set("transform/rotation", draft.rotation);
    if (mode === "orbit" && draft.tilt) { set("transform/rotationX", draft.tilt[0]); set("transform/rotationY", draft.tilt[1]); }
  }
  return { label: mode === "move" ? "Move Layers" : mode === "scale" ? "Scale Layer" : "Rotate Layer", steps };
}
