// @vitest-environment node
import { readFileSync } from "node:fs";
import { parse } from "opentype.js";
import { describe, expect, it } from "vitest";
import { closestWeight, usedFonts } from "./font-weights";
import { svgDocument, toXhtml } from "./markup";
import { shownCharacters } from "./shown-characters";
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

  it("knows every character a markup can show", () => {
    const shown = shownCharacters(toXhtml("<p style=\"text-transform:uppercase\" data-x=\"Ω\">Café &#9733; &#x2713; &times; &#99999999;</p><style>p::after{content:\"\\2192 ž\"}</style>"));
    expect([..."éÉ★✓×Ωω→žŽ"].filter((character) => !shown.has(character))).toEqual([]);
  });
});
