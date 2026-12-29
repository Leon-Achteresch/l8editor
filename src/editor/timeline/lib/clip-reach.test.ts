import { expect, it } from "vitest";
import { clipReach } from "./clip-reach";

const clip = { id: 1, name: "Clip", type: "Footage", in: 2, out: 5, start: 0, stretch: 100 };

it("reaches beyond a full composition only as far as the source goes", () => {
  expect(clipReach({ ...clip, sourceEnd: 8.02 }, 5, 30)).toBeCloseTo(8);
  expect(clipReach({ ...clip, sourceEnd: 5 }, 5, 30)).toBe(5);
  expect(clipReach({ ...clip, sourceEnd: null }, 5, 30)).toBeGreaterThan(3600);
});

it("stops at the end for music, clips that end earlier and clips that already run over", () => {
  expect(clipReach({ ...clip, sourceEnd: 8, audioOnly: true }, 5, 30)).toBe(5);
  expect(clipReach({ ...clip, out: 4, sourceEnd: 8 }, 5, 30)).toBe(5);
  expect(clipReach({ ...clip, out: 7, sourceEnd: 9 }, 5, 30)).toBe(7);
  expect(clipReach(clip, 5, 30)).toBe(5);
});
