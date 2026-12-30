import type { HalftonePicture, HalftoneStroke } from "../types/halftone";

const ASPECT = 16 / 9;
const LEVELS = 6;
const CELL = 10;
const LARGEST_DOT = 8.4;
const SMALLEST_DOT = 1.2;

export function halftoneSize(columns: number) {
  return { width: columns * CELL, height: Math.round(columns / ASPECT) * CELL };
}

export function halftone(picture: HalftonePicture, columns: number, time: number): HalftoneStroke[] {
  const rows = Math.round(columns / ASPECT);
  const strokes = new Map<string, HalftoneStroke>();
  for (let row = 0; row < rows; row += 1) for (let column = 0; column < columns; column += 1) {
    const { light, accent = false } = picture((column + 0.5) / rows, (row + 0.5) / rows, time);
    const level = Math.round(Math.min(1, Math.max(0, light)) * LEVELS);
    const key = `${accent ? "accent" : "plain"}-${level}`;
    const stroke = strokes.get(key) ?? { key, accent, width: SMALLEST_DOT + (LARGEST_DOT - SMALLEST_DOT) * level / LEVELS, path: "" };
    stroke.path += `M${(column + 0.5) * CELL} ${(row + 0.5) * CELL}h0`;
    strokes.set(key, stroke);
  }
  return [...strokes.values()];
}
