import { expect, it, vi } from "vitest";
import { fadeCurvePoints, fadeLevel } from "./fade-curve";
import { FREE_JOIN, fadeLength, formatEdgeDuration, moveJoin, snapToFrame } from "./edge-time";
import { joinAlign } from "./join-align";
import { transitionLengths, transitionTargetAt } from "./transition-target";

const RATES = [24000 / 1001, 25, 30000 / 1001, 60000 / 1001];

it("draws the same curves the engine renders", () => {
  expect(fadeLevel("linear", "video", 0.2)).toBeCloseTo(0.2, 9);
  expect(fadeLevel("smooth", "video", 0.2)).toBeCloseTo(0.104, 9);
  expect(fadeLevel("smooth", "audio", 0.5)).toBeCloseTo(Math.SQRT1_2, 9);
  expect(fadeLevel("exponential", "video", 0.5)).toBeCloseTo(0.1192, 4);
  expect(fadeCurvePoints("linear", "video", "start")).toBe("0,100 100,0");
  expect(fadeCurvePoints("linear", "video", "end")).toBe("0,0 100,100");
  expect(fadeCurvePoints("smooth", "audio", "end").split(" ")).toHaveLength(17);
});

it.each(RATES)("keeps every dragged length on whole frames at %d fps", (rate) => {
  for (const moved of [0, 0.013, 0.777, 3.2, 90]) {
    const frames = fadeLength(0.5, moved, 4, rate) * rate;
    expect(frames).toBeCloseTo(Math.round(frames), 6);
    expect(frames / rate).toBeLessThanOrEqual(4);
  }
  expect(fadeLength(0.5, -9, 4, rate)).toBe(0);
  expect(snapToFrame(1 / rate, rate)).toBeCloseTo(1 / rate, 9);
});

it("never drags a join below one frame or past its own length", () => {
  expect(moveJoin({ before: 0.4, after: 0.4 }, "before", -0.2, 25, FREE_JOIN)).toEqual({ before: 0.6, after: 0.4 });
  expect(moveJoin({ before: 0.4, after: 0.4 }, "before", 9, 25, FREE_JOIN)).toEqual({ before: 0, after: 0.4 });
  expect(moveJoin({ before: 0.4, after: 0 }, "before", 9, 25, FREE_JOIN)).toEqual({ before: 0.04, after: 0 });
  expect(moveJoin({ before: 0.4, after: 0.4 }, "move", 9, 25, FREE_JOIN)).toEqual({ before: 0, after: 0.8 });
  expect(moveJoin({ before: 0.4, after: 0.4 }, "move", -9, 25, FREE_JOIN)).toEqual({ before: 0.8, after: 0 });
  expect(moveJoin({ before: 0.4, after: 0.4 }, "before", -9, 25, [1.5, 3])).toEqual({ before: 1.48, after: 0.4 });
  expect(moveJoin({ before: 0.4, after: 0.4 }, "after", 99, 25, [1.5, 90])).toEqual({ before: 0.4, after: 60 });
  expect(moveJoin({ before: 0.4, after: 0.4 }, "move", 9, 25, [1.5, 0.6])).toEqual({ before: 0.2, after: 0.6 });
  expect(moveJoin({ before: 2, after: 0.4 }, "before", -1, 25, [1, 1])).toEqual({ before: 2, after: 0.4 });
});

it("names the position of a join and formats durations", () => {
  expect(joinAlign([3.52, 4.52], 4, 25)).toBe("center");
  expect(joinAlign([3, 4], 4, 25)).toBe("before");
  expect(joinAlign([4, 5], 4, 25)).toBe("after");
  expect(joinAlign([3.8, 4.8], 4, 25)).toBe("");
  expect(formatEdgeDuration(1 / 25, 25)).toBe("0,04 s · 1 Bild");
});

it("picks the nearer clip edge under the pointer and skips locked clips", () => {
  const clip = document.createElement("div");
  Object.assign(clip.dataset, { transitionClip: "4", transitionLength: "4" });
  const label = clip.appendChild(document.createElement("span"));
  vi.spyOn(clip, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 10, 400, 20));
  expect(transitionTargetAt([label], 120, 1)).toEqual({ layer: 4, edge: "start", duration: null, left: 100, top: 10, width: 100, height: 20 });
  expect(transitionTargetAt([label], 480, 1)).toEqual({ layer: 4, edge: "end", duration: null, left: 400, top: 10, width: 100, height: 20 });
  expect(transitionTargetAt([label], 480, 60)?.width).toBe(400);
  clip.dataset.transitionLocked = "true";
  expect(transitionTargetAt([label], 120, 1)).toBeNull();
  expect(transitionTargetAt([document.createElement("p")], 120, 1)).toBeNull();
});

it("reads the whole length of a transition across a cut, not only the share of one clip", () => {
  const edge = { kind: "dissolve" as const, curve: "linear" as const, duration: 0.5, effective: 0.5, partner: 3 };
  const lengths = transitionLengths({ transitions: { start: { ...edge, window: [4.5, 5.5] }, end: { ...edge, partner: null, duration: 2 } } });
  expect(lengths).toEqual({ "data-transition-start": 1, "data-transition-end": 2 });
  expect(transitionLengths({ transitions: { start: { ...edge, kind: undefined } } })["data-transition-start"]).toBeUndefined();
});
