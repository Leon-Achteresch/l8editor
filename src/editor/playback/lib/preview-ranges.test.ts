import { expect, it } from "vitest";
import { audioChunks } from "./audio-chunks";
import { resolveAutoResolution } from "./auto-resolution";
import { frameRanges } from "./frame-ranges";
import { playableSettings } from "./playable-settings";
import { preparationText } from "./preparation-text";
import type { PreviewSettings } from "../types/preview";

const settings: PreviewSettings = { loop: false, includeAudio: true, moveTimeToPreviewTime: true, resolution: "auto", customResolution: 2,
  plan: { start: 0, first: 30, end: 74, step: 1, fps: 30 } };
const fullHd = { width: 1920, height: 1080 };

it("joins neighbouring cached frames regardless of their arrival order", () => {
  expect(frameRanges([])).toEqual([]);
  expect(frameRanges([5, 0, 2, 1, 9, 8, 2])).toEqual([[0, 2], [5, 5], [8, 9]]);
});

it.each([[0, "full"], [480, "quarter"], [481, "third"], [641, "half"], [960, "half"], [961, "full"], [3000, "full"]])("picks the smallest sufficient size for %d displayed pixels", (shown, resolution) => {
  expect(resolveAutoResolution(settings, fullHd, shown).resolution).toBe(resolution);
});

it("keeps an explicit resolution even when the viewer is small", () => {
  expect(resolveAutoResolution({ ...settings, resolution: "full" }, fullHd, 100).resolution).toBe("full");
});

it("limits playback to the contiguous cached part when the cache is full", () => {
  const ready = new Set([30, 31, 32, 34, 35]);
  expect(playableSettings(settings, ready).plan).toMatchObject({ start: 30, first: 30, end: 32 });
  expect(playableSettings({ ...settings, loop: true }, ready).plan).toMatchObject({ start: 30, first: 30, end: 32 });
});

it("splits sound at the exact end of the range and restarts it with the loop", () => {
  expect([...audioChunks(settings, 30, 48_000)]).toEqual([{ position: 0, media: 48_000, frames: 48_000 }, { position: 48_000, media: 96_000, frames: 24_000 }]);
  const looped = audioChunks({ ...settings, loop: true }, 30, 48_000);
  const chunks = Array.from({ length: 6 }, () => looped.next().value);
  expect(chunks[2]).toEqual({ position: 72_000, media: 0, frames: 48_000 });
  expect(chunks[4]).toEqual({ position: 168_000, media: 96_000, frames: 24_000 });
  expect(chunks[5]).toEqual({ position: 192_000, media: 0, frames: 48_000 });
});

it("names the remaining time only when it is known and worth waiting for", () => {
  expect(preparationText({ share: 0.436, waitMs: null })).toBe("Vorrendern · 43 %");
  expect(preparationText({ share: 0.9, waitMs: 400 })).toBe("Vorrendern · 90 %");
  expect(preparationText({ share: 0.1, waitMs: 12_300 })).toBe("Vorrendern · 10 % · Start in 13 s");
  expect(preparationText({ share: 0, waitMs: 200_000 })).toBe("Vorrendern · 0 % · Start in 4 min · schneller mit kleinerer Auflösung");
});
