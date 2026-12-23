import { keyCompTime } from "../../inspector/lib/key-time";
import type { PropertyContext } from "../../inspector/types/properties";
import type { KeyframeDragRange, KeyframeDragTarget, KeyframeTransform } from "../types/keyframe-drag";

const ROUNDING = 1e-6;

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

function moveOffset({ duration, frameRate }: Pick<KeyframeDragTarget, "duration" | "frameRate">, seconds: number, { first, last }: KeyframeDragRange) {
  const earliest = Math.min(0, Math.ceil(-first * frameRate - ROUNDING));
  const latest = Math.max(0, Math.floor((duration - last) * frameRate + ROUNDING) - 1);
  return (Math.max(earliest, Math.min(latest, Math.round(seconds * frameRate))) || 0) / frameRate;
}

export function keyframeTransform(target: Pick<KeyframeDragTarget, "time" | "duration" | "frameRate">, seconds: number, scaling: boolean, range: KeyframeDragRange): KeyframeTransform {
  const { first, last, smallestGap } = range;
  const frame = 1 / target.frameRate;
  if (!scaling || first < 0 || smallestGap < frame * (1 - ROUNDING)) return { ...KEPT_KEYFRAMES, offset: moveOffset(target, seconds, range) };
  const fromStart = target.time - first < frame / 2;
  const anchor = fromStart ? last : first;
  const room = fromStart ? anchor / (anchor - first) : (target.duration - frame - anchor) / (last - anchor);
  const snapped = Math.round(seconds * target.frameRate) / target.frameRate;
  const wanted = (target.time + snapped - anchor) / (target.time - anchor);
  const smallest = Math.min(1, frame * (1 + ROUNDING) / smallestGap);
  return { offset: 0, scale: Math.max(smallest, Math.min(Math.max(1, room), wanted)), anchor };
}

export function keyframeDragBatch(target: KeyframeDragTarget, { offset, scale, anchor }: KeyframeTransform) {
  const select = { command: "keys.select", params: { comp: target.comp, keys: [{ layer: target.layer, prop: target.prop, time: target.keyTime }], timeBase: "layer", selectProperties: true } };
  const change = scale === 1
    ? { command: "keys.move", params: { delta: offset } }
    : { command: "keys.transform", params: { timeScale: scale, timeAnchor: anchor } };
  return { label: "Move Keyframes", steps: [...(target.selected ? [] : [select]), change] };
}
