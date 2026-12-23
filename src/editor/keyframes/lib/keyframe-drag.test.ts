import { expect, it } from "vitest";
import { keyframeDragBatch, keyframeDragRange, keyframeTransform } from "./keyframe-drag";

const target = { comp: 1, layer: 2, prop: 9, keyTime: 1.5, time: 1, duration: 10, frameRate: 30, selected: true, disabled: false, execute: async () => true };

it("moves on whole frames and stops the earliest keyframe at the start", () => {
  const range = keyframeDragRange([[1, 2], [3]]);
  expect(range).toEqual({ first: 1, last: 3, smallestGap: 1 });
  expect(keyframeTransform(2, 0.51, false, range, 30)).toEqual({ offset: 0.5, scale: 1, anchor: 0 });
  expect(keyframeTransform(2, -5, false, range, 30).offset).toBe(-1);
});

it("scales around the opposite end", () => {
  const range = keyframeDragRange([[1, 2, 3]]);
  expect(keyframeTransform(3, 2, true, range, 30)).toEqual({ offset: 0, scale: 2, anchor: 1 });
  expect(keyframeTransform(1, 1, true, range, 30)).toEqual({ offset: 0, scale: 0.5, anchor: 3 });
});

it("never squeezes two keyframes of a row onto one frame", () => {
  const range = keyframeDragRange([[0, 0.5, 1]]);
  const { scale } = keyframeTransform(1, -5, true, range, 30);
  expect(scale * 0.5 * 30).toBeCloseTo(1);
});

it("moves a single keyframe even while scaling", () => {
  expect(keyframeTransform(1, 1, true, keyframeDragRange([[1]]), 30)).toEqual({ offset: 1, scale: 1, anchor: 0 });
});

it("selects an unselected keyframe in the same undo step", () => {
  const select = { command: "keys.select", params: { comp: 1, keys: [{ layer: 2, prop: 9, time: 1.5 }], timeBase: "layer", selectProperties: true } };
  expect(keyframeDragBatch({ ...target, selected: false }, { offset: 0.5, scale: 1, anchor: 0 }).steps).toEqual([select, { command: "keys.move", params: { delta: 0.5 } }]);
  expect(keyframeDragBatch(target, { offset: 0, scale: 2, anchor: 1 }).steps).toEqual([{ command: "keys.transform", params: { timeScale: 2, timeAnchor: 1 } }]);
});
