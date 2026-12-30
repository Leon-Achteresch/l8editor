import { describe, expect, it } from "vitest";
import { motion } from "./motion";

const { interpolate, spring, stagger, noise, random, sequence, ease } = motion;

describe("motion", () => {
  it("clamps outside the given times and eases between them", () => {
    expect(interpolate(-1, [0, 1], [10, 20])).toBe(10);
    expect(interpolate(5, [0, 1], [10, 20])).toBe(20);
    expect(interpolate(0.5, [0, 1], [10, 20])).toBe(15);
    expect(interpolate(1.5, [0, 1, 2], [0, 10, 30], [ease.linear, ease.linear])).toBe(20);
    expect(interpolate(0.5, [0, 1], [0, 1], ease.out)).toBeGreaterThan(0.8);
  });

  it("mixes lists, colours and texts", () => {
    expect(interpolate(0.5, [0, 1], [[0, 10], [10, 20]])).toEqual([5, 15]);
    expect(interpolate(0.5, [0, 1], ["#000000", "#ffffff"])).toBe("#808080");
    expect(interpolate(0.5, [0, 1], ["translate(0px, 10%)", "translate(20px, 30%)"])).toBe("translate(10px, 20%)");
  });

  it("explains wrong times", () => {
    expect(() => interpolate(0, [0, 1, 0.5], [0, 1, 2])).toThrow("aufsteigen");
    expect(() => interpolate(0, [0, 1], [0])).toThrow("gleich viele");
  });

  it("springs from the delay on and settles on the target", () => {
    expect(spring(0.2, { delay: 0.3 })).toBe(0);
    expect(spring(6, { from: 2, to: 5 })).toBeCloseTo(5, 3);
    expect(Math.max(...Array.from({ length: 100 }, (_, index) => spring(index / 50, { damping: 8 })))).toBeGreaterThan(1.05);
    expect(Math.max(...Array.from({ length: 100 }, (_, index) => spring(index / 50, { damping: 60 })))).toBeLessThanOrEqual(1);
  });

  it("staggers from every side", () => {
    expect(stagger(2, 0.1)).toBeCloseTo(0.2);
    expect(stagger(0, 0.1, { from: "end", count: 5 })).toBeCloseTo(0.4);
    expect(stagger(2, 0.1, { from: "center", count: 5 })).toBe(0);
    expect(() => stagger(0, 0.1, { from: "center" })).toThrow("count");
  });

  it("gives the same chance for the same seed", () => {
    expect(random("a")).toBe(random("a"));
    expect(random("a")).not.toBe(random("b"));
    const values = Array.from({ length: 2000 }, (_, index) => random(index));
    expect(values.reduce((sum, value) => sum + value, 0) / values.length).toBeCloseTo(0.5, 1);
    expect(noise(1.3, 0.2, 4)).toBe(noise(1.3, 0.2, 4));
    expect(Math.abs(noise(1.3) - noise(1.301))).toBeLessThan(0.02);
  });

  it("cuts a scene into named parts", () => {
    const at = sequence({ titel: 2, produkt: 3 });
    expect(at(1)).toMatchObject({ name: "titel", index: 0, t: 1, progress: 0.5 });
    expect(at(2)).toMatchObject({ name: "produkt", t: 0 });
    expect(at(99).name).toBe("produkt");
    expect(at.end).toBe(5);
    expect(() => at(0).is("ende")).toThrow("Vorhanden: titel, produkt");
  });
});
