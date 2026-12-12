import { expect, it } from "vitest";
import { clipTempo, stretchForTempo, tempoDuration, tempoError } from "./clip-tempo";

it("converts between stretch and tempo and keeps the playback direction", () => {
  expect(clipTempo(200)).toBe(50);
  expect(clipTempo(-50)).toBe(200);
  expect(stretchForTempo(50, 100)).toBe(200);
  expect(stretchForTempo(200, -100)).toBe(-50);
});

it("previews the new clip duration", () => {
  expect(tempoDuration(4, 100, 200)).toBe(2);
  expect(tempoDuration(4, -200, 100)).toBe(2);
});

it("rejects zero, negative and out of range tempos", () => {
  expect(tempoError(0)).toBe("Tempo über 0 % wählen.");
  expect(tempoError(Number.NaN)).toBe("Tempo über 0 % wählen.");
  expect(tempoError(0.5)).toBeTruthy();
  expect(tempoError(50)).toBeNull();
});
