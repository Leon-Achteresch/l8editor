import type { Point, TransformDraft, TransformMotion, ViewerLayer } from "../types/scene";

export const DEGREES_PER_PIXEL = 0.15;
export const TURN_STEP = 15;

const step = (degrees: number, snap: boolean) => snap ? Math.round(degrees / TURN_STEP) * TURN_STEP : Math.round(degrees * 10) / 10;

export function spaceDraft(layer: ViewerLayer, space: NonNullable<ViewerLayer["space"]>, gesture: TransformMotion, delta: Point): TransformDraft {
  const { pivot } = space;
  const draft: TransformDraft = { layer, position: layer.position, scale: layer.scale, rotation: layer.rotation, matrix: layer.matrix, quad: layer.quad };
  if (gesture.mode === "move") {
    const [x, y, z] = [0, 1, 2].map((axis) => layer.position[axis] + space.right[axis] * delta[0] + space.down[axis] * delta[1]);
    const [a, b, c, d] = layer.quad.map(([px, py]): Point => [px + delta[0], py + delta[1]]);
    const moved = { ...layer, space: { ...space, pivot: [pivot[0] + delta[0], pivot[1] + delta[1]] satisfies Point } };
    return { ...draft, layer: moved, position: [x, y, z], quad: [a, b, c, d] };
  }
  const from: Point = [gesture.start[0] - pivot[0], gesture.start[1] - pivot[1]];
  const to: Point = [gesture.current[0] - pivot[0], gesture.current[1] - pivot[1]];
  if (gesture.mode === "scale") {
    const reach = Math.hypot(...from);
    const ratio = reach > 1e-6 ? Math.hypot(...to) / reach : 1;
    const [a, b, c, d] = layer.quad.map(([x, y]): Point => [pivot[0] + (x - pivot[0]) * ratio, pivot[1] + (y - pivot[1]) * ratio]);
    return { ...draft, scale: [layer.scale[0] * ratio, layer.scale[1] * ratio, layer.scale[2] * ratio], quad: [a, b, c, d] };
  }
  if (gesture.mode === "rotate") {
    const turn = ((Math.atan2(to[1], to[0]) - Math.atan2(from[1], from[0])) * 180 / Math.PI + 540) % 360 - 180;
    return { ...draft, rotation: step(layer.rotation + (space.mirrored ? -turn : turn), gesture.shift) };
  }
  if (gesture.mode === "orbit") {
    const [x, y] = [gesture.current[0] - gesture.start[0], gesture.current[1] - gesture.start[1]];
    return { ...draft, tilt: [step(space.rotationX + y * DEGREES_PER_PIXEL, gesture.shift), step(space.rotationY - x * DEGREES_PER_PIXEL, gesture.shift)] };
  }
  return draft;
}
