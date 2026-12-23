import { keyCompTime } from "../../inspector/lib/key-time";
import type { PropertyContext } from "../../inspector/types/properties";
import type { KeyframeDragRange, KeyframeDragTarget, KeyframeTransform } from "../types/keyframe-drag";

export const KEPT_KEYFRAMES: KeyframeTransform = { offset: 0, scale: 1, anchor: 0 };

export function selectedKeyRows(context: PropertyContext): number[][] {
  const rows = new Map<string, number[]>();
  for (const key of context.selectedKeys ?? []) {
    const layer = key.layer === context.layer ? context : context.layers?.find((item) => item.id === key.layer);
    const row = `${key.layer}:${key.prop}`;
    rows.set(row, [...(rows.get(row) ?? []), keyCompTime(key.time, { start: layer?.start ?? 0, stretch: layer?.stretch ?? 100 })]);
  }
  return [...rows.values()];
}

export function keyframeDragRange(rows: number[][]): KeyframeDragRange {
  const times = rows.flat();
  const gaps = rows.flatMap((row) => {
    const sorted = [...row].sort((a, b) => a - b);
    return sorted.slice(1).map((time, index) => time - sorted[index]);
  });
  const first = Math.min(...times);
  const last = Math.max(...times);
  return { first, last, smallestGap: Math.min(...gaps, last - first) };
}

export function keyframeTransform(target: Pick<KeyframeDragTarget, "time" | "duration" | "frameRate">, seconds: number, scaling: boolean, { first, last, smallestGap }: KeyframeDragRange): KeyframeTransform {
  const { time, duration, frameRate } = target;
  const frame = 1 / frameRate;
  const end = duration - frame;
  const snapped = Math.round(seconds * frameRate) / frameRate;
  if (!scaling || smallestGap < frame / 2) return { ...KEPT_KEYFRAMES, offset: Math.max(Math.min(0, -first), Math.min(Math.max(0, end - last), snapped)) };
  const fromEnd = time - first < frame / 2;
  const anchor = fromEnd ? last : first;
  const room = fromEnd ? anchor / (anchor - first) : (end - anchor) / (last - anchor);
  const wanted = (time + snapped - anchor) / (time - anchor);
  return { offset: 0, scale: Math.max(Math.min(1, frame / smallestGap), Math.min(Math.max(1, room), wanted)), anchor };
}

export function keyframeDragBatch(target: KeyframeDragTarget, { offset, scale, anchor }: KeyframeTransform) {
  const select = { command: "keys.select", params: { comp: target.comp, keys: [{ layer: target.layer, prop: target.prop, time: target.keyTime }], timeBase: "layer", selectProperties: true } };
  const change = scale === 1
    ? { command: "keys.move", params: { delta: offset } }
    : { command: "keys.transform", params: { timeScale: scale, timeAnchor: anchor } };
  return { label: "Move Keyframes", steps: [...(target.selected ? [] : [select]), change] };
}
