import { expect, it } from "vitest";
import type { ReferenceVideo } from "../types/reference-video";
import { clock, estimatedTokens, referenceSummary } from "./reference-format";

const SHEET = { mediaType: "image/jpeg", data: "", width: 780, height: 444, times: [1, 2, 3], caption: "" };
const VIDEO: ReferenceVideo = {
  name: "a.mp4", width: 1920, height: 1080, duration: 75, start: 0, end: 60, still: false, profile: "Profil",
  sheet: SHEET, detailedSheet: SHEET,
};

it("writes times with tenths and carries over minutes", () => {
  expect([0, 9.94, 59.96, 75.5, 3600].map(clock)).toEqual(["0:00,0", "0:09,9", "1:00,0", "1:15,5", "60:00,0"]);
});

it("summarizes the section and the images that are really sent", () => {
  const wish = { closeness: "style", variants: 1, images: true } as const;
  const video = { ...VIDEO, detailedSheet: { ...SHEET, times: [1, 2, 3, 4] } };
  expect(referenceSummary(video, wish)).toBe("0:00,0–1:00,0 · 3 Bilder");
  expect(referenceSummary(video, { ...wish, closeness: "exact" })).toBe("0:00,0–1:00,0 · 4 Bilder");
  expect(referenceSummary(video, { ...wish, images: false })).toBe("0:00,0–1:00,0 · ohne Bilder");
  expect(referenceSummary({ ...VIDEO, still: true, sheet: { ...SHEET, times: [0] } }, wish)).toBe("Standbild · 1 Bild");
});

it("counts fewer tokens without images", () => {
  const wish = { closeness: "style", variants: 1 } as const;
  const withImages = estimatedTokens(VIDEO, { ...wish, images: true });
  expect(estimatedTokens(VIDEO, { ...wish, images: false })).toBeLessThan(withImages);
  expect(withImages % 100).toBe(0);
});
