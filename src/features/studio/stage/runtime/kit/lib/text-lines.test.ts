import { describe, expect, it } from "vitest";
import { breakLines } from "./text-lines";

const measure = (line: string) => line.length;

describe("text lines", () => {
  it("keeps own breaks and wraps at the width", () => {
    expect(breakLines("Hallo\nWelt", 0, measure)).toEqual(["Hallo", "Welt"]);
    expect(breakLines("Alles auf einen Blick", 9, measure)).toEqual(["Alles auf", "einen", "Blick"]);
    expect(breakLines("Donaudampfschifffahrt ja", 5, measure)).toEqual(["Donaudampfschifffahrt", "ja"]);
  });
});
