// @vitest-environment node
import { readFileSync } from "node:fs";
import { parse } from "opentype.js";
import { describe, expect, it } from "vitest";
import { closestWeight, usedFonts } from "./font-weights";
import { svgDocument, toXhtml } from "./markup";
import { subsetFont } from "./subset-font";

const bytes = new Uint8Array(readFileSync("src-tauri/engine/assets/fonts/Inter-Bold.ttf"));
const font = (family: string, weight: number) => ({ family, weight, url: `${family}${weight}` });

describe("html markup", () => {
  it("turns everyday html into valid xhtml", () => {
    expect(toXhtml("A & B<br>C&nbsp;&auml;&unbekannt;")).toBe("A &amp; B<br/>C\u00a0ä&amp;unbekannt;");
    expect(toXhtml("<img src=\"a?x=1&y=2\">")).toBe("<img decoding=\"sync\" src=\"a?x=1&amp;y=2\"/>");
    expect(toXhtml("<svg viewBox=\"0 0 1 1\"></svg>")).toContain("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox");
    expect(toXhtml("a &lt; b &#8364;")).toBe("a &lt; b &#8364;");
    expect(() => toXhtml("<video src=\"a\"></video>")).toThrow("kit.video");
  });

  it("draws at any scale with the same layout size", () => {
    expect(svgDocument("x", "", 100, 50, 2)).toContain("width=\"200\" height=\"100\" viewBox=\"0 0 100 50\"");
  });
});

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
    const wanted = [..."ä8"].map((letter) => full.charToGlyphIndex(letter));
    const small = subsetFont(bytes, wanted);
    const read = parse(small.buffer);
    const drawn = (letter: string) => read.charToGlyph(letter).getPath(0, 0, 100).commands.length;
    expect(small.length).toBeLessThan(bytes.length * 0.75);
    expect(drawn("ä")).toBe(full.charToGlyph("ä").getPath(0, 0, 100).commands.length);
    expect(drawn("8")).toBeGreaterThan(5);
    expect(drawn("Q")).toBe(0);
    expect(read.charToGlyph("Q").advanceWidth).toBe(full.charToGlyph("Q").advanceWidth);
  });
});
