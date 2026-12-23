import { expect, it } from "vitest";
import type { PropertyContext } from "../../inspector/types/properties";
import { keyframeDragBatch, keyframeDragRange, keyframeTransform, selectedKeyRows } from "./keyframe-drag";

const FPS = 30;
const DURATION = 10;
const target = { comp: 1, layer: 2, prop: 9, keyTime: 1.5, time: 1, duration: DURATION, frameRate: FPS, selected: true, selection: () => [], disabled: false, execute: async () => true };
const drag = (time: number, seconds: number, scaling: boolean, rows: number[][], frameRate = FPS) => keyframeTransform({ time, duration: DURATION, frameRate }, seconds, scaling, keyframeDragRange(rows));
const offset = (seconds: number, times: number[]) => drag(times[0], seconds, false, [times]).offset;

function engineFrames(times: number[], { offset, scale, anchor }: ReturnType<typeof keyframeTransform>, frameRate: number) {
  return times.map((time) => scale === 1 ? (time + offset) * frameRate : Math.round(Math.max(0, anchor + (time - anchor) * scale) * frameRate));
}

it("moves on whole frames and keeps every keyframe inside the composition", () => {
  expect(offset(0.51, [1, 3])).toBe(0.5);
  expect(offset(-5, [1, 3])).toBe(-1);
  expect(3 + offset(50, [1, 3])).toBeCloseTo(DURATION - 1 / FPS);
});

it("never rounds a keyframe between two frames past the start", () => {
  expect(offset(-5, [0.6 / FPS])).toBe(0);
  expect(offset(-5, [1.6 / FPS])).toBeCloseTo(-1 / FPS);
});

it("lets keyframes outside the composition come back but not go further out", () => {
  expect(offset(-1, [-2, 1])).toBe(0);
  expect(offset(1, [-2, 1])).toBe(1);
  expect(offset(1, [12])).toBe(0);
  expect(offset(-3, [12])).toBe(-3);
});

it("scales around the opposite end", () => {
  expect(drag(3, 2, true, [[1, 2, 3]])).toEqual({ offset: 0, scale: 2, anchor: 1 });
  expect(drag(1, 1, true, [[1, 2, 3]])).toEqual({ offset: 0, scale: 0.5, anchor: 3 });
});

it.each([
  ["before the start", [-1, -0.5, 2], 2, 0.5], ["closer than a frame", Array.from({ length: 10 }, (_, index) => index * 0.6 / FPS), 5.4 / FPS, 1 / FPS],
])("moves instead of scaling when a keyframe lies %s", (_, times, time, seconds) => {
  expect(drag(time, seconds, true, [times]).scale).toBe(1);
});

it("keeps a positive scale with one keyframe per row", () => {
  expect(drag(2, -4, true, [[1], [2]]).scale).toBeGreaterThan(0);
});

it("never lets the engine put two keyframes of a row on one frame", () => {
  let seed = 7;
  const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  for (let round = 0; round < 20_000; round += 1) {
    const frameRate = [24, 24000 / 1001, 30, 60][round % 4];
    const fraction = round % 3 ? 0 : random();
    const rows = Array.from({ length: 1 + Math.floor(random() * 3) }, () => [...new Set(Array.from({ length: 1 + Math.floor(random() * 6) }, () => Math.floor(random() * 9 * frameRate)))].map((frame) => (frame + fraction) / frameRate));
    const times = rows.flat();
    const time = random() < 0.5 ? Math.min(...times) : Math.max(...times);
    const change = drag(time, (random() - 0.5) * 24, random() < 0.8, rows, frameRate);
    for (const row of rows) {
      const frames = engineFrames(row, change, frameRate);
      expect(new Set(frames).size).toBe(row.length);
      expect(Math.min(...frames)).toBeGreaterThanOrEqual(-1e-6);
    }
  }
});

it("counts selected keyframes of collapsed, shifted and reversed layers in composition time", () => {
  const context: PropertyContext = { comp: 1, layer: 2, time: 0, frameRate: FPS, duration: DURATION, start: 1, stretch: 100, busy: false, execute: target.execute,
    layers: [{ id: 2, name: "A", start: 1, stretch: 100 }, { id: 3, name: "B", start: 4, stretch: -200 }],
    selectedKeys: [{ layer: 2, prop: 9, time: 0 }, { layer: 3, prop: 7, time: 0.5 }, { layer: 2, prop: 9, time: 2 }] };
  expect(selectedKeyRows(context)).toEqual([[1, 3], [3]]);
});

it("selects an unselected keyframe in the same undo step", () => {
  const select = { command: "keys.select", params: { comp: 1, keys: [{ layer: 2, prop: 9, time: 1.5 }], timeBase: "layer", selectProperties: true } };
  expect(keyframeDragBatch({ ...target, selected: false }, { offset: 0.5, scale: 1, anchor: 0 }).steps).toEqual([select, { command: "keys.move", params: { delta: 0.5 } }]);
  expect(keyframeDragBatch(target, { offset: 0, scale: 2, anchor: 1 }).steps).toEqual([{ command: "keys.transform", params: { timeScale: 2, timeAnchor: 1 } }]);
});
