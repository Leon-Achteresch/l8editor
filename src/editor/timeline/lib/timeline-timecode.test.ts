import { expect, it } from "vitest";
import { timelineTimecode } from "./timeline-timecode";

it("formats frames across minute and hour boundaries", () => {
  expect(timelineTimecode(59 + 29 / 30, 30)).toBe("00:00:59:29");
  expect(timelineTimecode(60, 30)).toBe("00:01:00:00");
  expect(timelineTimecode(3600, 24)).toBe("01:00:00:00");
  expect(timelineTimecode(-1, 30)).toBe("00:00:00:00");
});

it.each([24000 / 1001, 30000 / 1001, 60000 / 1001, 25.1, 120])("matches engine non-drop-frame counting at actual rate %s", rate => {
  const base = Math.ceil(rate);
  const frame = base * 60;
  const zeroFrame = base >= 100 ? "000" : "00";
  expect(timelineTimecode(frame / rate, rate)).toBe(`00:01:00:${zeroFrame}`);
  expect(timelineTimecode((frame - 1) / rate, rate)).toBe(`00:00:59:${String(base - 1).padStart(base >= 100 ? 3 : 2, "0")}`);
});

it("rejects invalid rates and non-finite times", () => {
  for (const [time, rate] of [[NaN, 30], [Infinity, 30], [0, 0], [0, -1], [0, Infinity]]) {
    expect(timelineTimecode(time, rate)).toBe("—");
  }
});
