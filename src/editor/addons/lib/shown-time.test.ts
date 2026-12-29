import { expect, it } from "vitest";
import { PLAN } from "../test/addons";
import { addonPlanSchema } from "./addon-preview";
import { shownTime } from "./shown-time";

const plan = addonPlanSchema.parse({ ...PLAN, start: 12, duration: 4 });

it("points to a moment in which the add-on has entered the open video", () => {
  expect(shownTime({ id: "highlight" }, true, plan)).toBe(13);
  expect(shownTime({ id: "highlight", comp: 4, layer: 9 }, true, plan)).toBe(13);
  expect(shownTime({ id: "highlight" }, true, { ...plan, duration: 1 })).toBe(12.5);
});

it("counts from the beginning in a composition of its own", () => {
  expect(shownTime({ id: "highlight" }, false, plan)).toBe(1);
  expect(shownTime({ id: "highlight", comp: 4 }, true, plan)).toBe(1);
});

it("leaves the playhead alone when the place in the video is unknown", () => {
  expect(shownTime({ id: "highlight" }, true, null)).toBeUndefined();
  expect(shownTime({ id: "highlight", comp: 4, layer: 9 }, false, plan)).toBeUndefined();
});
