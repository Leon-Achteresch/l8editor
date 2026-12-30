import { parse, type Font } from "opentype.js";
import type { StageFont } from "../../../types/stage-messages";
import { dataUrl } from "./base64";
import { closestWeight, usedFonts } from "./font-weights";
import { subsetFont } from "./subset-font";

const LATIN = Array.from({ length: 95 }, (_, index) => String.fromCharCode(32 + index)).join("");
const COMMON = `${LATIN}äöüÄÖÜßéèêáàâóòôíìîúùûçñ€§°·•–—…„“”‚‘’«»×÷±→←↑↓✓©®™\u00a0\u202f`;

interface LoadedFont {
  source: StageFont;
  bytes: Uint8Array<ArrayBuffer>;
  font: Font;
  characters: Set<string>;
  css: string;
}

export interface FontLibrary {
  families: string[];
  outline: (name: string) => Promise<Font>;
  css: (markup: string) => Promise<string>;
}

const textOf = (markup: string) => markup.replace(/<[^>]*>/g, "");

function parseName(name: string, fonts: readonly StageFont[]): { family: string; weight: number } {
  const [family, weight = "700"] = name.split(":");
  const known = [...new Set(fonts.map((font) => font.family))];
  const found = known.find((entry) => entry.toLowerCase() === family.trim().toLowerCase());
  if (!found) throw new Error(`Die Schrift "${family}" gehört nicht zum Auftrag. Vorhanden: ${known.join(", ") || "keine"}. Weitere über das Feld fonts anfordern.`);
  if (!/^\d{3}$/.test(weight.trim())) throw new Error(`Die Schriftstärke "${weight}" gibt es nicht. Richtig ist etwa "${found}:700".`);
  return { family: found, weight: Number(weight) };
}

export function createFontLibrary(fonts: readonly StageFont[]): FontLibrary {
  const loaded = new Map<StageFont, Promise<LoadedFont>>();

  async function load(source: StageFont): Promise<LoadedFont> {
    const response = await fetch(source.url);
    if (!response.ok) throw new Error(`Die Schrift ${source.family} ${source.weight} lässt sich nicht laden.`);
    const buffer = await response.arrayBuffer();
    const face = new FontFace(source.family, buffer, { weight: String(source.weight) });
    document.fonts.add(await face.load());
    return { source, bytes: new Uint8Array(buffer), font: parse(buffer), characters: new Set(), css: "" };
  }

  function get(source: StageFont) {
    const known = loaded.get(source) ?? load(source);
    loaded.set(source, known);
    return known;
  }

  function grow(entry: LoadedFont, text: string) {
    const missing = [...new Set(text)].filter((character) => !entry.characters.has(character));
    if (missing.length === 0 && entry.css) return entry.css;
    [...COMMON, ...missing].forEach((character) => entry.characters.add(character));
    const glyphs = [...entry.characters].map((character) => entry.font.charToGlyphIndex(character)).filter((glyph) => glyph > 0);
    const bytes = subsetFont(entry.bytes, glyphs);
    entry.css = `@font-face{font-family:"${entry.source.family}";font-weight:${entry.source.weight};src:url(${dataUrl("font/ttf", bytes)})}`;
    return entry.css;
  }

  return {
    families: [...new Set(fonts.map((font) => font.family))],
    async outline(name) {
      const { family, weight } = parseName(name, fonts);
      const own = fonts.filter((font) => font.family === family);
      const closest = closestWeight(own.map((font) => font.weight), weight);
      const source = own.find((font) => font.weight === closest) ?? own[0];
      return (await get(source)).font;
    },
    async css(markup) {
      const entries = await Promise.all(usedFonts(markup, fonts).map(get));
      const text = textOf(markup);
      return entries.map((entry) => grow(entry, text)).join("");
    },
  };
}
