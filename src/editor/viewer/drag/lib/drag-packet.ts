import { z } from "zod";
import type { DragScene } from "../types/drag-layers";

const MAGIC = 0x38475244;
const HEADER_BYTES = 8;
const size = z.number().int().positive();
const metaSchema = z.object({
  width: size.optional(), height: size.optional(), above: z.boolean().default(false),
  layers: z.array(z.object({ id: z.number().int(), width: size, height: size, offset: z.tuple([z.number(), z.number()]), scale: z.number().positive(), opacity: z.number().min(0).max(1), placed: z.boolean().default(false) })),
});

export function parseDragScene(packet: unknown): DragScene | null {
  const invalid = () => new Error("Ungültige Ebenen für die Live-Vorschau.");
  if (!(packet instanceof ArrayBuffer) || packet.byteLength < HEADER_BYTES) throw invalid();
  const header = new DataView(packet);
  const metaBytes = header.getUint32(4, true);
  if (header.getUint32(0, true) !== MAGIC || HEADER_BYTES + metaBytes > packet.byteLength) throw invalid();
  const meta = metaSchema.parse(JSON.parse(new TextDecoder().decode(new Uint8Array(packet, HEADER_BYTES, metaBytes))));
  if (!meta.width || !meta.height || meta.layers.length === 0) return null;
  const { width, height } = meta;
  let offset = HEADER_BYTES + metaBytes;
  const take = (columns: number, rows: number) => {
    const bytes = columns * rows * 4;
    if (offset + bytes > packet.byteLength) throw invalid();
    const pixels = new Uint8Array(packet, offset, bytes);
    offset += bytes;
    return pixels;
  };
  const below = take(width, height);
  const layers = meta.layers.map((layer) => ({ ...layer, pixels: take(layer.width, layer.height) }));
  const above = meta.above ? take(width, height) : null;
  if (offset !== packet.byteLength) throw invalid();
  return { width, height, below, layers, above };
}
