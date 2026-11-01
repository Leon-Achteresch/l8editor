import type { PreviewDecodedFrame, PreviewDelta, PreviewFrame, PreviewPatch } from "../types/preview-stream";
import { PREVIEW_BLOCK_BYTES, PREVIEW_BLOCK_FRAMES, PREVIEW_MAX_PIXELS, PREVIEW_MAX_SIDE } from "./preview-limits";

const PACKET_MAGIC = 0x38505256;
const REFERENCE_MAGIC = 0x38505252;
const DELTA_MAGIC = 0x3850444c;
const DELTA_HEADER_BYTES = 24;
const HEADER_BYTES = 16;
const STORE_MAGIC = 0x38505354;
const BATCH_MAGIC = 0x38504254;
const BATCH_HEADER_BYTES = 8;
const MAX_BATCH_FRAMES = 16;
const MAX_BATCH_BYTES = 8 * 1024 * 1024;

function parseDelta(value: ArrayBuffer, offset: number, length: number): PreviewDelta {
  if (length < DELTA_HEADER_BYTES) throw new Error("Unvollständige Vorschauänderung.");
  const data = new DataView(value, offset, length);
  const frame = data.getUint32(4, true);
  const sourceFrame = data.getUint32(8, true);
  const width = data.getUint32(12, true);
  const height = data.getUint32(16, true);
  const count = data.getUint32(20, true);
  if (sourceFrame >= frame || width < 1 || height < 1 || width > PREVIEW_MAX_SIDE || height > PREVIEW_MAX_SIDE
    || width * height > PREVIEW_MAX_PIXELS || count < 1 || count > height) {
    throw new Error("Ungültige Vorschauänderung.");
  }
  let cursor = DELTA_HEADER_BYTES;
  let previousRow = -1;
  const patches: PreviewPatch[] = [];
  const rowBytes = width * 4;
  for (let index = 0; index < count; index++) {
    if (cursor + 8 > length) throw new Error("Unvollständige Vorschauänderung.");
    const destination = data.getUint32(cursor, true);
    const bytes = data.getUint32(cursor + 4, true);
    cursor += 8;
    const row = Math.floor(destination / rowBytes);
    if (destination % 4 !== 0 || bytes < 4 || bytes % 4 !== 0 || row <= previousRow || row >= height
      || Math.floor((destination + bytes - 1) / rowBytes) !== row || cursor + bytes > length) {
      throw new Error("Ungültige Vorschauänderung.");
    }
    patches.push({ offset: destination, rgba: new Uint8ClampedArray(value, offset + cursor, bytes) });
    previousRow = row;
    cursor += bytes;
  }
  if (cursor !== length) throw new Error("Ungültige Vorschauänderungslänge.");
  return { frame, sourceFrame, width, height, patches };
}

function parsePreviewPacket(value: ArrayBuffer, offset: number, length: number): PreviewFrame {
  if (length < HEADER_BYTES) {
    throw new Error("Ungültige Vorschaudaten.");
  }
  const header = new DataView(value, offset, length);
  if (header.getUint32(0, true) === STORE_MAGIC && length === HEADER_BYTES && header.getUint32(12, true) <= 1) {
    return { frame: header.getUint32(4, true), block: header.getUint32(8, true), sealed: header.getUint32(12, true) === 1 };
  }
  if (header.getUint32(0, true) === DELTA_MAGIC) return parseDelta(value, offset, length);
  const frame = header.getUint32(4, true);
  const width = header.getUint32(8, true);
  const height = header.getUint32(12, true);
  if (header.getUint32(0, true) === REFERENCE_MAGIC && length === HEADER_BYTES && width < frame && height === 0) {
    return { frame, sourceFrame: width };
  }
  if (header.getUint32(0, true) !== PACKET_MAGIC || width < 1 || height < 1
    || width > PREVIEW_MAX_SIDE || height > PREVIEW_MAX_SIDE || width * height > PREVIEW_MAX_PIXELS
    || length !== HEADER_BYTES + width * height * 4) {
    throw new Error("Ungültiges Vorschaubild.");
  }
  return { frame, width, height, rgba: new Uint8ClampedArray(value, offset + HEADER_BYTES, width * height * 4) };
}

function parsePackets(value: unknown, maxBytes: number, maxFrames: number): PreviewFrame[] {
  if (!(value instanceof ArrayBuffer) || value.byteLength < BATCH_HEADER_BYTES) throw new Error("Ungültige Vorschaudaten.");
  const data = new DataView(value);
  if (data.getUint32(0, true) !== BATCH_MAGIC) return [parsePreviewPacket(value, 0, value.byteLength)];
  const count = data.getUint32(4, true);
  if (count < 1 || count > maxFrames || value.byteLength > maxBytes) throw new Error("Ungültiges Vorschaupaket.");
  let offset = BATCH_HEADER_BYTES;
  const frames: PreviewFrame[] = [];
  for (let index = 0; index < count; index++) {
    if (offset + 4 > value.byteLength) throw new Error("Unvollständiges Vorschaupaket.");
    const length = data.getUint32(offset, true);
    offset += 4;
    if (offset + length > value.byteLength) throw new Error("Unvollständiges Vorschaubild.");
    frames.push(parsePreviewPacket(value, offset, length));
    offset += length;
  }
  if (offset !== value.byteLength) throw new Error("Ungültige Vorschaupaketlänge.");
  return frames;
}

export function parsePreviewPackets(value: unknown): PreviewFrame[] {
  return parsePackets(value, MAX_BATCH_BYTES, MAX_BATCH_FRAMES);
}

export function parsePreviewBlock(value: unknown): PreviewDecodedFrame[] {
  if (!(value instanceof ArrayBuffer) || value.byteLength < BATCH_HEADER_BYTES || new DataView(value).getUint32(0, true) !== BATCH_MAGIC) {
    throw new Error("Ungültiger Vorschau-Cacheblock.");
  }
  return parsePackets(value, PREVIEW_BLOCK_BYTES, PREVIEW_BLOCK_FRAMES).map((frame) => {
    if ("block" in frame) throw new Error("Ungültiger Vorschau-Cacheblock.");
    return frame;
  });
}
