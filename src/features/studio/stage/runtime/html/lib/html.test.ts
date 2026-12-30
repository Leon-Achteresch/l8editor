// @vitest-environment node
import { readFileSync } from "node:fs";
import { parse } from "opentype.js";
import { describe, expect, it } from "vitest";
import { closestWeight, usedFonts } from "./font-weights";
import { subsetFont } from "./subset-font";

const bytes = new Uint8Array(readFileSync("src-tauri/engine/assets/fonts/Inter-Bold.ttf"));
const font = (family: string, weight: number) => ({ family, weight, url: `${family}${weight}` });

describe("fonts in html", () => {
  const fonts = [font("Inter", 400), font("Inter", 700), font("Playfair Display", 600)];

  it("embeds only the weights and families in use", () => {
    expect(usedFonts("<p>Hallo</p>", fonts).map(({ url }) => url)).toEqual(["Inter400"]);
    expect(usedFonts("<b>Hallo</b>", fonts).map(({ url }) => url)).toEqual(["Inter400", "Inter700"]);
    expect(usedFonts("<p style=\"font-weight:650;font-family:Playfair Display\">x</p>", fonts).map(({ url }) => url)).toEqual(["Inter400", "Inter700", "Playfair Display600"]);
  });

  it("picks the closest weight like a browser", () => {
    expect(closestWeight([400, 700], 500)).toBe(400);
    expect(closestWeight([400, 700], 600)).toBe(700);
    expect(closestWeight([400, 700], 300)).toBe(400);
    expect(closestWeight([600], 400)).toBe(600);
  });

  it("keeps used letters, their stand-ins and the metrics", () => {
    const full = parse(bytes.buffer);
    const wanted = [..."ä8"].map((letter) => [letter.codePointAt(0) ?? 0, full.charToGlyphIndex(letter)] as const);
    const small = subsetFont(bytes, new Map(wanted));
    const read = parse(small.buffer);
    const drawn = (letter: string) => read.charToGlyph(letter).getPath(0, 0, 100).commands.length;
    expect(small.length).toBeLessThan(bytes.length * 0.75);
    expect(drawn("ä")).toBe(full.charToGlyph("ä").getPath(0, 0, 100).commands.length);
    expect(drawn("8")).toBeGreaterThan(5);
    expect(read.charToGlyph("ä").advanceWidth).toBe(full.charToGlyph("ä").advanceWidth);
  });

  it("leaves letters it does not carry to the next font", () => {
    const full = parse(bytes.buffer);
    const read = parse(subsetFont(bytes, new Map([[0xe4, full.charToGlyphIndex("ä")]])).buffer);
    expect(read.charToGlyphIndex("ä")).toBe(full.charToGlyphIndex("ä"));
    expect(read.charToGlyphIndex("Q")).toBe(0);
  });
});
