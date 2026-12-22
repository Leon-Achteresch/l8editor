import { expect, it } from "vitest";
import { dueTick } from "./frame-tick";

function play(fps: number, refreshHz: number, jitter: (index: number) => number, phase = 0) {
  const shown: number[] = [];
  let tick = -1;
  for (let index = 0; index < refreshHz * 60; index++) {
    const next = dueTick(phase + index * 1000 / refreshHz + jitter(index), tick, 1000 / fps);
    if (next !== tick) shown.push(next);
    tick = next;
  }
  return shown;
}

it.each([24, 25, 29.97, 30, 50, 60])("shows every frame of a %d fps project once and in order on a 74 Hz display", (fps) => {
  const shown = play(fps, 74, (index) => Math.sin(index) * 1.2);
  expect(shown).toEqual(shown.map((_, index) => index));
  expect(shown.length).toBeGreaterThanOrEqual(Math.floor(fps * 60) - 1);
});

it("neither repeats nor drops frames when display and project run at the same rate with jitter at the frame edge", () => {
  const shown = play(60, 60, (index) => Math.sin(index * 7) * 1.4, 1.4);
  expect(shown).toEqual(Array.from({ length: 60 * 60 }, (_, index) => index));
});

it("jumps to the due frame after a long hitch instead of playing in slow motion", () => {
  expect(dueTick(500, 3, 1000 / 30)).toBe(15);
});
