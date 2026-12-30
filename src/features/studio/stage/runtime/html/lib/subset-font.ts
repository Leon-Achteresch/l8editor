import type { Table } from "../types/subset-font";
import { withSubstitutes } from "./glyph-substitutes";

const HEADER_BYTES = 12;
const RECORD_BYTES = 16;
const MAPPING_BYTES = 28;
const GROUP_BYTES = 12;
const WINDOWS = 3;
const FULL_UNICODE = 10;
const SEGMENTED_COVERAGE = 12;
const COMPOSITE = { wordArguments: 1, scale: 8, more: 32, twoScales: 64, matrix: 128 };

function readTables(font: Uint8Array): { version: number; tables: Table[] } {
  const view = new DataView(font.buffer, font.byteOffset, font.byteLength);
  const tables = Array.from({ length: view.getUint16(4) }, (_, index) => {
    const at = HEADER_BYTES + index * RECORD_BYTES;
    const tag = String.fromCharCode(...font.subarray(at, at + 4));
    return { tag, data: font.subarray(view.getUint32(at + 8), view.getUint32(at + 8) + view.getUint32(at + 12)) };
  });
  return { version: view.getUint32(0), tables };
}

const viewOf = (data: Uint8Array) => new DataView(data.buffer, data.byteOffset, data.byteLength);
const padded = (length: number) => (length + 3) & ~3;

function checksum(data: Uint8Array): number {
  let sum = 0;
  for (let index = 0; index < data.length; index += 4) sum = (sum + ((data[index] << 24) | ((data[index + 1] ?? 0) << 16) | ((data[index + 2] ?? 0) << 8) | (data[index + 3] ?? 0))) >>> 0;
  return sum;
}

function writeTables(version: number, tables: Table[]): Uint8Array<ArrayBuffer> {
  const start = HEADER_BYTES + tables.length * RECORD_BYTES;
  const result = new Uint8Array(tables.reduce((size, { data }) => size + padded(data.length), start));
  const view = viewOf(result);
  const power = Math.floor(Math.log2(tables.length));
  view.setUint32(0, version);
  view.setUint16(4, tables.length);
  view.setUint16(6, 2 ** power * RECORD_BYTES);
  view.setUint16(8, power);
  view.setUint16(10, (tables.length - 2 ** power) * RECORD_BYTES);
  let offset = start;
  tables.forEach(({ tag, data }, index) => {
    const at = HEADER_BYTES + index * RECORD_BYTES;
    for (let letter = 0; letter < 4; letter++) result[at + letter] = tag.charCodeAt(letter);
    view.setUint32(at + 4, checksum(data));
    view.setUint32(at + 8, offset);
    view.setUint32(at + 12, data.length);
    result.set(data, offset);
    offset += padded(data.length);
  });
  return result;
}

function glyphParts(glyph: Uint8Array): number[] {
  if (glyph.length < 10) return [];
  const view = viewOf(glyph);
  if (view.getInt16(0) >= 0) return [];
  const parts: number[] = [];
  let at = 10;
  let flags = COMPOSITE.more;
  while (flags & COMPOSITE.more) {
    flags = view.getUint16(at);
    parts.push(view.getUint16(at + 2));
    at += 4 + (flags & COMPOSITE.wordArguments ? 4 : 2);
    if (flags & COMPOSITE.scale) at += 2;
    else if (flags & COMPOSITE.twoScales) at += 4;
    else if (flags & COMPOSITE.matrix) at += 8;
  }
  return parts;
}

function writeMapping(glyphs: ReadonlyMap<number, number>): Uint8Array {
  const table = new Uint8Array(MAPPING_BYTES + glyphs.size * GROUP_BYTES);
  const view = viewOf(table);
  view.setUint16(2, 1);
  view.setUint16(4, WINDOWS);
  view.setUint16(6, FULL_UNICODE);
  view.setUint32(8, 12);
  view.setUint16(12, SEGMENTED_COVERAGE);
  view.setUint32(16, table.length - 12);
  view.setUint32(24, glyphs.size);
  [...glyphs].sort(([a], [b]) => a - b).forEach(([code, glyph], index) => {
    const at = MAPPING_BYTES + index * GROUP_BYTES;
    view.setUint32(at, code);
    view.setUint32(at + 4, code);
    view.setUint32(at + 8, glyph);
  });
  return table;
}

export function subsetFont(font: Uint8Array<ArrayBuffer>, glyphs: ReadonlyMap<number, number>): Uint8Array<ArrayBuffer> {
  const { version, tables } = readTables(font);
  const table = (tag: string) => tables.find((entry) => entry.tag === tag)?.data;
  const [glyf, loca, head] = [table("glyf"), table("loca"), table("head")];
  if (!glyf || !loca || !head) return font;
  const long = viewOf(head).getInt16(50) === 1;
  const old = viewOf(loca);
  const count = loca.length / (long ? 4 : 2) - 1;
  const offset = (glyph: number) => (long ? old.getUint32(glyph * 4) : old.getUint16(glyph * 2) * 2);
  const read = (glyph: number) => glyf.subarray(offset(glyph), offset(glyph + 1));
  const keep = new Set<number>([0]);
  const waiting = [...withSubstitutes(table("GSUB"), glyphs.values())];
  while (waiting.length > 0) {
    const glyph = waiting.pop() ?? 0;
    if (glyph >= count || (keep.has(glyph) && glyph !== 0)) continue;
    keep.add(glyph);
    waiting.push(...glyphParts(read(glyph)).filter((part) => !keep.has(part)));
  }
  const kept = [...keep].sort((a, b) => a - b);
  const shapes = new Uint8Array(kept.reduce((size, glyph) => size + padded(read(glyph).length), 0));
  const places = new Uint8Array(loca.length);
  const next = viewOf(places);
  let at = 0;
  for (let glyph = 0; glyph <= count; glyph++) {
    if (long) next.setUint32(glyph * 4, at);
    else next.setUint16(glyph * 2, at / 2);
    if (glyph === count || !keep.has(glyph)) continue;
    const shape = read(glyph);
    shapes.set(shape, at);
    at += padded(shape.length);
  }
  const replaced: Record<string, Uint8Array> = { glyf: shapes, loca: places, cmap: writeMapping(glyphs) };
  return writeTables(version, tables.filter(({ tag }) => tag !== "DSIG").map(({ tag, data }) => ({ tag, data: replaced[tag] ?? data })));
}
