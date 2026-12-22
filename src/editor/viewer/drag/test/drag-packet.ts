import type { DragPacketLayer } from "../types/fake-webgl";

const MAGIC = 0x38475244;

export function encodeDragPacket(meta: unknown, pixelBytes: number, magic = MAGIC): ArrayBuffer {
  const text = new TextEncoder().encode(JSON.stringify(meta));
  const padded = new Uint8Array(Math.ceil(text.length / 4) * 4).fill(32);
  padded.set(text);
  const out = new Uint8Array(8 + padded.length + pixelBytes);
  new DataView(out.buffer).setUint32(0, magic, true);
  new DataView(out.buffer).setUint32(4, padded.length, true);
  out.set(padded, 8);
  for (let index = 0; index < pixelBytes; index++) out[8 + padded.length + index] = index;
  return out.buffer;
}

export function dragPacket(layers: DragPacketLayer[], { width = 32, height = 18, above = false } = {}): ArrayBuffer {
  const full = layers.map((layer) => ({ width: 8, height: 4, offset: [-40, -20], scale: 0.1, opacity: 1, ...layer }));
  const bytes = full.reduce((sum, layer) => sum + layer.width * layer.height * 4, width * height * 4 * (above ? 2 : 1));
  return encodeDragPacket({ width, height, above, layers: full }, bytes);
}
