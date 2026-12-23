import type { KeyframeDragRange, KeyframeDragTarget, KeyframeTransform } from "../types/keyframe-drag";

const HALF_FRAME = 0.5;

export const KEPT_KEYFRAMES: KeyframeTransform = { offset: 0, scale: 1, anchor: 0 };

export function keyframeDragRange(rows: number[][]): KeyframeDragRange {
  const times = rows.flat();
  const gaps = rows.flatMap((row) => {
    const sorted = [...row].sort((a, b) => a - b);
    return sorted.slice(1).map((time, index) => time - sorted[index]);
  });
  return { first: Math.min(...times), last: Math.max(...times), smallestGap: Math.min(...gaps, Number.POSITIVE_INFINITY) };
}

export function keyframeTransform(time: number, seconds: number, scaling: boolean, range: KeyframeDragRange, frameRate: number): KeyframeTransform {
  const snapped = Math.round(seconds * frameRate) / frameRate;
  const span = range.last - range.first;
  if (!scaling || span <= HALF_FRAME / frameRate) return { ...KEPT_KEYFRAMES, offset: Math.max(snapped, Math.min(0, -range.first)) };
  const anchor = time - range.first < HALF_FRAME / frameRate ? range.last : range.first;
  const smallest = 1 / frameRate / range.smallestGap;
  return { offset: 0, scale: Math.max(smallest, (time + snapped - anchor) / (time - anchor)), anchor };
}

export function keyframeDragBatch(target: KeyframeDragTarget, { offset, scale, anchor }: KeyframeTransform) {
  const select = { command: "keys.select", params: { comp: target.comp, keys: [{ layer: target.layer, prop: target.prop, time: target.keyTime }], timeBase: "layer", selectProperties: true } };
  const change = scale === 1
    ? { command: "keys.move", params: { delta: offset } }
    : { command: "keys.transform", params: { timeScale: scale, timeAnchor: anchor } };
  return { label: "Move Keyframes", steps: [...(target.selected ? [] : [select]), change] };
}
