declare module "opentype.js" {
  export type PathCommand =
    | { type: "M" | "L"; x: number; y: number }
    | { type: "Q"; x: number; y: number; x1: number; y1: number }
    | { type: "C"; x: number; y: number; x1: number; y1: number; x2: number; y2: number }
    | { type: "Z" };

  export interface Glyph {
    index: number;
    advanceWidth?: number;
    getPath: (x: number, y: number, fontSize: number, options?: object, font?: Font) => { commands: PathCommand[] };
  }

  export interface Font {
    unitsPerEm: number;
    ascender: number;
    descender: number;
    tables: Record<string, Record<string, unknown> | undefined>;
    charToGlyph: (character: string) => Glyph;
    charToGlyphIndex: (character: string) => number;
    getKerningValue: (left: Glyph, right: Glyph) => number;
  }

  export function parse(buffer: ArrayBuffer): Font;
}
