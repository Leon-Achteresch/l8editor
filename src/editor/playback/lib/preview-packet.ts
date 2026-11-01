import type { PreviewFrame } from "../types/preview-stream";

const PACKET_MAGIC = 0x38505256;
const REFERENCE_MAGIC = 0x38505252;
const HEADER_BYTES = 16;
const MAX_SIDE = 960;
const BATCH_MAGIC = 0x38504254;
const BATCH_HEADER_BYTES = 8;
const MAX_BATCH_FRAMES = 16;
const MAX_BATCH_BYTES = 8 * 1024 * 1024;

function parsePreviewPacket(value: ArrayBuffer, offset: number, length: number): PreviewFrame {
  if (length < HEADER_BYTES) {
    throw new Error("Ungültige Vorschaudaten.");
  }
  const header = new DataView(value, offset, length);
  const frame = header.getUint32(4, true);
  const width = header.getUint32(8, true);
  const height = header.getUint32(12, true);
  if (header.getUint32(0, true) === REFERENCE_MAGIC && length === HEADER_BYTES && width < frame && height === 0) {
    return { frame, sourceFrame: width };
  }
  if (header.getUint32(0, true) !== PACKET_MAGIC || width < 1 || height < 1
    || width > MAX_SIDE || height > MAX_SIDE || length !== HEADER_BYTES + width * height * 4) {
    throw new Error("Ungültiges Vorschaubild.");
  }
  return { frame, width, height, rgba: new Uint8ClampedArray(value, offset + HEADER_BYTES, width * height * 4) };
}

export function parsePreviewPackets(value: unknown): PreviewFrame[] {
  if (!(value instanceof ArrayBuffer) || value.byteLength < BATCH_HEADER_BYTES) throw new Error("Ungültige Vorschaudaten.");
  const data = new DataView(value);
  if (data.getUint32(0, true) !== BATCH_MAGIC) return [parsePreviewPacket(value, 0, value.byteLength)];
  const count = data.getUint32(4, true);
  if (count < 1 || count > MAX_BATCH_FRAMES || value.byteLength > MAX_BATCH_BYTES) throw new Error("Ungültiges Vorschaupaket.");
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
