import type { EditorPixels } from "../types/frame";

const HEADER_BYTES = 12;
const MAX_SIDE = 960;
const PIXEL_MAGIC = 0x38465245;

export function parseEditorPixels(packet: unknown, width: number, height: number): EditorPixels {
  if (!(packet instanceof ArrayBuffer) || width < 1 || height < 1 || width > MAX_SIDE || height > MAX_SIDE
    || !Number.isInteger(width) || !Number.isInteger(height) || packet.byteLength !== HEADER_BYTES + width * height * 4) {
    throw new Error("Ungültige binäre Editorvorschau.");
  }
  const view = new DataView(packet);
  if (view.getUint32(0, true) !== PIXEL_MAGIC || view.getUint32(4, true) !== width || view.getUint32(8, true) !== height) {
    throw new Error("Ungültiges Editor-Bildformat.");
  }
  return { data: new Uint8ClampedArray(packet, HEADER_BYTES), width, height };
}

export function parsePixelPacket(packet: unknown): EditorPixels {
  if (!(packet instanceof ArrayBuffer) || packet.byteLength < HEADER_BYTES) throw new Error("Ungültige binäre Editorvorschau.");
  const header = new DataView(packet);
  return parseEditorPixels(packet, header.getUint32(4, true), header.getUint32(8, true));
}
