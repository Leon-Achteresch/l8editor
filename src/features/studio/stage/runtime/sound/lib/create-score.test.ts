import { describe, expect, it } from "vitest";
import type { MoodName, SoundScore } from "../types/sound";
import { renderSound } from "./create-score";
import { leadVoices } from "./harmony";
import { loudness } from "./master";
import { MOODS } from "./moods";
import { planMusic, readyMusic } from "./music-plan";

const RATE = 48_000;
const LOUDEST = 10 ** (-1 / 20);

const split = (samples: Float32Array) => ({ left: new Float32Array(samples.filter((_, index) => index % 2 === 0)), right: new Float32Array(samples.filter((_, index) => index % 2 === 1)) });
const render = (length: number, compose: (audio: SoundScore) => void) => renderSound([compose], length) ?? new Float32Array();
const energy = (samples: Float32Array, from: number, to: number) => samples.slice(from * RATE * 2, to * RATE * 2).reduce((sum, value) => sum + value * value, 0) / ((to - from) * RATE * 2);

describe("sound of a scene", () => {
  it.each(Object.keys(MOODS) as MoodName[])("plays %s at broadcast loudness without clipping", (mood) => {
    const samples = render(6, (audio) => audio.music({ mood }));
    expect(samples).toHaveLength(6 * RATE * 2);
    expect(samples.every(Number.isFinite)).toBe(true);
    expect(samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0)).toBeLessThan(LOUDEST);
    expect(loudness(split(samples))).toBeGreaterThan(-18);
    expect(loudness(split(samples))).toBeLessThan(-15);
    expect(Math.abs(samples[0]) + Math.abs(samples[samples.length - 1])).toBeLessThan(0.001);
  });

  it("gives the same samples every time", () => {
    const compose = (audio: SoundScore) => { audio.whoosh(0); audio.shimmer(0.3); audio.typing(0.5, { length: 0.5 }); audio.music({ mood: "playful" }); };
    expect(render(1.5, compose)).toEqual(render(1.5, compose));
  });

  it("puts a hit where it was asked for", () => {
    const samples = render(3, (audio) => audio.hit(1.5));
    expect(energy(samples, 0, 1.49)).toBeLessThan(1e-6);
    expect(energy(samples, 1.5, 1.7)).toBeGreaterThan(0.001);
  });

  it("explains wrong input", () => {
    expect(() => render(2, (audio) => audio.music({ mood: "laut" as MoodName }))).toThrow("Vorhanden: warm, elegant, driving, playful, epic, dark, calm");
    expect(() => render(2, (audio) => audio.hit("a" as unknown as number))).toThrow("Zeit in Sekunden");
    expect(() => render(2, (audio) => audio.music({ key: "X" }))).toThrow("Tonart");
    expect(renderSound([], 3)).toBeNull();
  });
});

describe("music plan", () => {
  const plan = planMusic(readyMusic({ mood: "epic", bpm: 90, hits: [4, 8.5], sections: [{ from: 0, to: 4, intensity: 0.2 }, { from: 4, to: 12, intensity: 0.9 }] }, 12));

  it("starts a bar on every cut and ends on the last one", () => {
    expect(plan.beats.some((beat) => Math.abs(beat.time - 4) < 1e-6 && beat.step === 0 && beat.chordStart)).toBe(true);
    expect(plan.final.time).toBeCloseTo(8.5);
    expect(plan.final.time + plan.final.length).toBeCloseTo(12);
  });

  it("follows the sections", () => {
    expect(plan.intensity(2)).toBeLessThan(0.3);
    expect(plan.intensity(6)).toBeGreaterThan(0.6);
  });

  it("moves the voices as little as possible", () => {
    const [first, second] = MOODS.epic.chords;
    const before = leadVoices(first, null);
    const after = leadVoices(second, before);
    expect(after.reduce((sum, note, index) => sum + Math.abs(note - before[index]), 0)).toBeLessThanOrEqual(8);
  });
});
