import { expect, it } from "vitest";
import type { PropertyContext } from "../../inspector/types/properties";
import { keyframeDragBatch, keyframeDragRange, keyframeTransform, selectedKeyRows } from "./keyframe-drag";

const FPS = 30;
const DURATION = 10;
const target = { comp: 1, layer: 2, prop: 9, keyTime: 1.5, time: 1, duration: DURATION, frameRate: FPS, selected: true, selection: () => [], disabled: false, execute: async () => true };
const drag = (time: number, seconds: number, scaling: boolean, rows: number[][]) => keyframeTransform({ ...target, time }, seconds, scaling, keyframeDragRange(rows));
const scaled = (times: number[], { scale, anchor }: { scale: number; anchor: number }) => times.map((time) => anchor + (time - anchor) * scale);

it("moves on whole frames and keeps every keyframe inside the composition", () => {
  expect(drag(2, 0.51, false, [[1, 2], [3]])).toEqual({ offset: 0.5, scale: 1, anchor: 0 });
  expect(drag(2, -5, false, [[1, 2], [3]]).offset).toBe(-1);
  expect(3 + drag(2, 50, false, [[1, 2], [3]]).offset).toBeCloseTo(DURATION - 1 / FPS);
});

it("scales around the opposite end", () => {
  expect(drag(3, 2, true, [[1, 2, 3]])).toEqual({ offset: 0, scale: 2, anchor: 1 });
  expect(drag(1, 1, true, [[1, 2, 3]])).toEqual({ offset: 0, scale: 0.5, anchor: 3 });
});

it("never pushes scaled keyframes together at the start or past the end", () => {
  const early = scaled([1, 1.5, 5], drag(1, -3, true, [[1, 1.5, 5]]));
  expect(early[0]).toBeCloseTo(0);
  expect(early[1]).toBeGreaterThan(0.5);
  expect(scaled([1, 5], drag(5, 40, true, [[1, 5]]))[1]).toBeCloseTo(DURATION - 1 / FPS);
});

it("never squeezes two keyframes of a row onto one frame", () => {
  expect(drag(1, -5, true, [[0, 0.5, 1]]).scale * 0.5 * FPS).toBeCloseTo(1);
  expect(drag(2, -5, true, [[0, 2], [1, 1.1]]).scale * 0.1 * FPS).toBeCloseTo(1);
});

it("keeps a positive scale with one keyframe per row", () => {
  expect(drag(2, -4, true, [[1], [2]]).scale).toBeGreaterThan(0);
});

it("moves a single keyframe even while scaling", () => {
  expect(drag(1, 1, true, [[1]])).toEqual({ offset: 1, scale: 1, anchor: 0 });
});

it("counts selected keyframes of collapsed, shifted and stretched layers in composition time", () => {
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
