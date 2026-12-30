import type { Font, Glyph } from "opentype.js";
import * as THREE from "three";
import { withDefaults } from "../../scene/lib/names";
import type { TextGroup, TextOptions } from "../types/kit";
import type { KitContext } from "../types/kit-context";
import { describe } from "./describe";
import { materials } from "./materials";
import { createMesh } from "./mesh";
import { smoothSolid } from "./shapes";
import { breakLines } from "./text-lines";

const CURVE_STEPS = 12;
const BEVEL_STEPS = 4;
const ALIGN = { left: 0, center: 0.5, right: 1 };

interface GlyphStyle {
  size: number;
  depth: number;
  bevel: number;
}

function glyphShapes(glyph: Glyph, size: number, font: Font): THREE.Shape[] {
  const path = new THREE.ShapePath();
  for (const command of glyph.getPath(0, 0, size, undefined, font).commands) {
    if (command.type === "M") path.moveTo(command.x, -command.y);
    else if (command.type === "L") path.lineTo(command.x, -command.y);
    else if (command.type === "Q") path.quadraticCurveTo(command.x1, -command.y1, command.x, -command.y);
    else if (command.type === "C") path.bezierCurveTo(command.x1, -command.y1, command.x2, -command.y2, command.x, -command.y);
  }
  return path.subPaths.length > 0 ? path.toShapes() : [];
}

function glyphGeometry(shapes: THREE.Shape[], advance: number, { depth, bevel }: GlyphStyle): THREE.BufferGeometry {
  const edge = Math.min(bevel, depth / 2);
  const body = depth - edge * 2;
  const geometry = new THREE.ExtrudeGeometry(shapes, { depth: Math.max(0.0001, body), bevelEnabled: edge > 0, bevelSize: edge, bevelThickness: edge, bevelOffset: -edge, bevelSegments: BEVEL_STEPS, curveSegments: CURVE_STEPS });
  geometry.translate(-advance / 2, 0, -body / 2);
  return smoothSolid(geometry);
}

function wrapAround(lines: THREE.Group[], radius: number): void {
  lines.forEach((line) => line.children.forEach((word) => word.children.forEach((seat) => {
    const angle = (line.position.x + word.position.x + seat.position.x) / radius;
    seat.position.set(Math.sin(angle) * radius - line.position.x - word.position.x, 0, (Math.cos(angle) - 1) * radius);
    seat.rotation.y = angle;
  })));
}

export function createText(context: KitContext) {
  const cache = new Map<string, THREE.BufferGeometry | null>();

  return async (text: string, options?: TextOptions): Promise<TextGroup> => {
    if (typeof text !== "string" || !text.trim()) throw new Error("kit.text braucht zuerst den Text, etwa kit.text(\"Hallo\", { size: 1 }).");
    const size = options?.size ?? 1;
    const style = withDefaults("kit.text", { font: `${context.fonts.families[0] ?? "Inter"}:700`, size, depth: size * 0.2, bevel: size * 0.018, material: null as THREE.Material | null, spacing: -0.02, lineHeight: 1.05, align: "center" as const, width: 0, bend: 0, name: "" }, options);
    if (!(style.align in ALIGN)) throw new Error(`kit.text: align "${String(style.align)}" gibt es nicht. Vorhanden: ${Object.keys(ALIGN).join(", ")}.`);
    const font = await context.fonts.outline(style.font);
    const unit = style.size / font.unitsPerEm;
    const material = style.material ?? materials.clay();
    const measure = (line: string) => {
      const glyphs = [...line].map((character) => font.charToGlyph(character));
      return glyphs.reduce((width, glyph, index) => width + (glyph.advanceWidth ?? 0) * unit + style.spacing * style.size + (index > 0 ? font.getKerningValue(glyphs[index - 1], glyph) * unit : 0), -style.spacing * style.size);
    };
    const rows = breakLines(text, style.width, measure);
    const widest = Math.max(...rows.map(measure));
    const step = style.lineHeight * style.size;
    const capHeight = ((font.tables.os2?.sCapHeight as number | undefined) || font.ascender * 0.72) * unit;
    const height = capHeight + step * (rows.length - 1);
    const letters: THREE.Mesh[] = [];
    const words: THREE.Group[] = [];

    const shape = (character: string, glyph: Glyph) => {
      const key = [style.font, character, style.size, style.depth, style.bevel].join("|");
      if (!cache.has(key)) {
        const shapes = glyphShapes(glyph, style.size, font);
        cache.set(key, shapes.length > 0 ? glyphGeometry(shapes, (glyph.advanceWidth ?? 0) * unit, style) : null);
      }
      return cache.get(key) ?? null;
    };

    const lines = rows.map((row, rowIndex) => {
      const line = new THREE.Group();
      line.position.set((widest - measure(row)) * (ALIGN[style.align] - 0.5), height / 2 - capHeight - rowIndex * step, 0);
      let pen = -measure(row) / 2;
      let before: Glyph | null = null;
      let word: THREE.Group | null = null;
      for (const character of row) {
        const glyph = font.charToGlyph(character);
        if (before) pen += font.getKerningValue(before, glyph) * unit;
        before = glyph;
        const advance = (glyph.advanceWidth ?? 0) * unit;
        const geometry = shape(character, glyph);
        if (/\s/.test(character)) word = null;
        else if (geometry) {
          if (!word) {
            word = new THREE.Group();
            word.position.x = pen;
            words.push(word);
            line.add(word);
          }
          const seat = new THREE.Group();
          const letter = createMesh(geometry, material);
          seat.position.x = pen + advance / 2 - word.position.x;
          seat.add(letter);
          word.add(seat);
          letters.push(letter);
        }
        pen += advance + style.spacing * style.size;
      }
      return line;
    });
    if (style.bend) wrapAround(lines, style.bend);
    const group = describe(new THREE.Group(), "Text", style.name || `Text „${text.replace(/\s+/g, " ").trim()}“`, text);
    group.add(...lines);
    return Object.assign(group, { letters, words, lines, width: widest, height });
  };
}
