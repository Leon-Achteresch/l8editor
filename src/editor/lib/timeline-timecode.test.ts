import { expect, it } from "vitest";
import { timelineTimecode } from "./timeline-timecode";

it("formats frames across minute and hour boundaries", () => {
  expect(timelineTimecode(59 + 29 / 30, 30)).toBe("00:00:59:29");
  expect(timelineTimecode(60, 30)).toBe("00:01:00:00");
  expect(timelineTimecode(3600, 24)).toBe("01:00:00:00");
  expect(timelineTimecode(-1, 30)).toBe("00:00:00:00");
});
