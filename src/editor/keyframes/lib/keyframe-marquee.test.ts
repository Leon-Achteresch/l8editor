import { expect, it } from "vitest";
import { keysInside, marqueeRect } from "./keyframe-marquee";

function marker(x: number, key: object) {
  const element = document.createElement("button");
  element.dataset.key = JSON.stringify(key);
  element.getBoundingClientRect = () => new DOMRect(x - 5, 45, 10, 10);
  return element;
}

it("collects the keyframes whose centre lies in the frame, in any drag direction", () => {
  const first = { layer: 1, prop: 2, time: 0.5 };
  const markers = [marker(20, first), marker(200, { layer: 1, prop: 2, time: 4 })];
  expect(keysInside(markers, marqueeRect(100, 80, 10, 30))).toEqual([first]);
  expect(keysInside(markers, marqueeRect(100, 10, 10, 30))).toEqual([]);
});
