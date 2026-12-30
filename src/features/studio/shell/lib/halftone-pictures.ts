import type { HalftoneDot, HalftonePicture, HalftonePictureName } from "../types/halftone";

const MIDDLE = 8 / 9;
const EMPTY: HalftoneDot = { light: 0 };
const ROWS = 18;
const TEXT_ROWS = [
  "#####.#####.#...#.#####",
  "..#...#.....#...#...#..",
  "..#...#......#.#....#..",
  "..#...####....#.....#..",
  "..#...#......#.#....#..",
  "..#...#.....#...#...#..",
  "..#...#####.#...#...#..",
];
const TEXT_LEFT = 3;
const TEXT_TOP = 5;
const WORDS = [[0.42, 0.72], [0.76, 1.02], [1.06, 1.36]] as const;

const inside = (x: number, y: number, left: number, top: number, right: number, bottom: number) => x >= left && x <= right && y >= top && y <= bottom;
const wave = (value: number) => 0.5 + 0.5 * Math.sin(value);

function type(x: number, y: number, time: number): HalftoneDot {
  const [column, row] = [Math.floor(x * ROWS) - TEXT_LEFT, Math.floor(y * ROWS) - TEXT_TOP];
  if (TEXT_ROWS[row]?.[column] === "#") return { light: 0.72 + 0.28 * wave(column * 0.35 - time * 4) };
  if (row >= 0 && row < TEXT_ROWS.length && (column === 25 || column === 26)) return { light: 0.35 + 0.65 * wave(time * 5 + 1.6), accent: true };
  return EMPTY;
}

function speech(x: number, y: number, time: number): HalftoneDot {
  const spoken = Math.floor(time * 2.5) % WORDS.length;
  const word = y > 0.76 && y < 0.88 ? WORDS.findIndex(([from, to]) => x > from && x < to) : -1;
  if (word >= 0) return { light: 1, accent: word === spoken };
  if (y > 0.7) return EMPTY;
  const head = Math.hypot(x - MIDDLE, y - 0.3) / 0.19;
  const body = Math.hypot((x - MIDDLE) / 1.35, y - 0.82) / 0.3;
  const nearest = Math.min(head, body);
  return nearest < 1 ? { light: 0.35 + 0.55 * Math.max(0, 1 - Math.hypot(x - MIDDLE - 0.12, y - 0.2) * 1.5) } : EMPTY;
}

function beat(x: number, y: number, time: number): HalftoneDot {
  const bar = Math.floor(x * 6);
  const height = 0.12 + 0.3 * wave(bar * 1.9 + time * 6) * (0.55 + 0.45 * wave(bar * 0.8 - time * 2));
  if ((x * 6) % 1 > 0.68 || Math.abs(y - 0.5) > height) return EMPTY;
  return { light: 1 - Math.abs(y - 0.5) * 1.3, accent: bar === (4 + Math.floor(time * 2)) % 11 };
}

function space(x: number, y: number, time: number): HalftoneDot {
  const [across, down] = [x - MIDDLE, y - 0.48];
  const [along, off] = [across * 0.94 - down * 0.34, across * 0.34 + down * 0.94];
  const orbit = Math.hypot(along / 0.62, off / 0.17);
  const ball = Math.hypot(across, down) / 0.31;
  if (Math.abs(orbit - 1) < 0.17 && (off > 0 || ball > 1)) return { light: 0.45 + 0.55 * wave(Math.atan2(off / 0.17, along / 0.62) - time * 3), accent: true };
  if (ball > 1) return EMPTY;
  const depth = Math.sqrt(1 - ball * ball);
  return { light: 0.2 + 0.8 * Math.max(0, (-across - down) * 1.7 + depth * 0.6) };
}

function app(x: number, y: number, time: number): HalftoneDot {
  const [left, right] = [MIDDLE - 0.26, MIDDLE + 0.26];
  if (!inside(x, y, left, 0.02, right, 0.98)) return EMPTY;
  if (!inside(x, y, left + 0.06, 0.08, right - 0.06, 0.92)) return { light: 0.5 };
  if (!inside(x, y, left + 0.1, 0.13, right - 0.1, 0.87)) return EMPTY;
  if (y > 0.76) return { light: 1, accent: true };
  if (y < 0.42) return { light: 0.55 + 0.4 * wave(x * 7 + y * 5 - time * 4) };
  if (y > 0.48 && y < 0.56) return { light: 0.8 };
  return y > 0.6 && y < 0.68 && x < MIDDLE + 0.04 ? { light: 0.8 } : EMPTY;
}

function product(x: number, y: number, time: number): HalftoneDot {
  const across = Math.abs(x - MIDDLE);
  const shine = 0.35 + 0.6 * Math.max(0, 1 - Math.abs(x - MIDDLE + 0.1 - 0.14 * Math.sin(time * 1.6)) / 0.2);
  if (y > 0.05 && y < 0.2) return across < 0.1 ? { light: shine } : EMPTY;
  if (y >= 0.24 && y < 0.34) return across < 0.06 + (y - 0.24) * 1.8 ? { light: shine * 0.8 } : EMPTY;
  if (y < 0.34 || y > 0.95 || across > 0.24) return EMPTY;
  return y > 0.5 && y < 0.74 ? { light: 0.55 + shine * 0.45, accent: true } : { light: shine * 0.85 };
}

function horizon(x: number, y: number): HalftoneDot {
  const near = 0.76 + 0.07 * Math.sin(x * 3.1 + 0.6);
  const far = 0.62 + 0.05 * Math.sin(x * 4.6 + 2.2);
  if (y > near) return { light: 0.06 + (y - near) * 0.5 };
  if (y > far) return { light: 0.5 - (y - far) * 2.4 };
  const sun = Math.hypot(x - 1.24, y - 0.4);
  if (sun < 0.15) return { light: 0.95, accent: true };
  return { light: Math.max(0, 0.34 - sun * 0.5) + Math.max(0, y - 0.35) * 0.35 };
}

export const HALFTONE_PICTURES: Record<HalftonePictureName, HalftonePicture> = { app, beat, horizon, product, space, speech, type };
