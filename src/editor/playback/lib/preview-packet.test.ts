import { expect, it } from "vitest";
import { parsePreviewPackets } from "./preview-packet";

function image(frame: number) {
  const packet = new ArrayBuffer(24);
  const header = new DataView(packet);
  [0x38505256, frame, 2, 1].forEach((value, index) => header.setUint32(index * 4, value, true));
  new Uint8Array(packet, 16).fill(255);
  return packet;
}

function batch(packets: ArrayBuffer[]) {
  const data = new ArrayBuffer(8 + packets.reduce((size, packet) => size + 4 + packet.byteLength, 0));
  const header = new DataView(data);
  header.setUint32(0, 0x38504254, true);
  header.setUint32(4, packets.length, true);
  let offset = 8;
  for (const packet of packets) {
    header.setUint32(offset, packet.byteLength, true);
    new Uint8Array(data, offset + 4, packet.byteLength).set(new Uint8Array(packet));
    offset += 4 + packet.byteLength;
  }
  return data;
}

it("parses ordered batches without copying pixel storage", () => {
  const data = batch([image(0), image(1), image(2)]);
  const frames = parsePreviewPackets(data);
  expect(frames.map((frame) => frame.frame)).toEqual([0, 1, 2]);
  for (const frame of frames) {
    if (!("rgba" in frame)) throw new Error("Expected pixels");
    expect(frame.rgba.buffer).toBe(data);
    expect(frame.rgba).toEqual(new Uint8ClampedArray(8).fill(255));
  }
});

it("rejects empty, oversized, truncated and trailing batch data", () => {
  expect(() => parsePreviewPackets(batch([]))).toThrow("Vorschaupaket");
  expect(() => parsePreviewPackets(batch(Array.from({ length: 17 }, (_, frame) => image(frame))))).toThrow("Vorschaupaket");
  const data = batch([image(0), image(1)]);
  expect(() => parsePreviewPackets(data.slice(0, -1))).toThrow("Vorschaubild");
  expect(() => parsePreviewPackets(data.slice(0, 36))).toThrow("Vorschaupaket");
  const trailing = new ArrayBuffer(data.byteLength + 1);
  new Uint8Array(trailing).set(new Uint8Array(data));
  expect(() => parsePreviewPackets(trailing)).toThrow("Vorschaupaketlänge");
  const corrupt = batch([image(0)]);
  new DataView(corrupt).setUint32(8, 1, true);
  expect(() => parsePreviewPackets(corrupt)).toThrow("Vorschaudaten");
});

function delta() {
  const data = new ArrayBuffer(48);
  const header = new DataView(data);
  [0x3850444c, 3, 1, 4, 3, 2, 4, 4, 0xff336699, 44, 4, 0xff112233]
    .forEach((value, index) => header.setUint32(index * 4, value, true));
  return data;
}

it("parses lossless changed rows as views into the received packet", () => {
  const packet = batch([image(0), delta()]);
  const frames = parsePreviewPackets(packet);
  const frame = frames[1];
  if (!frame || !("patches" in frame)) throw new Error("Expected changes");
  expect(frame).toMatchObject({ frame: 3, sourceFrame: 1, width: 4, height: 3 });
  expect(frame.patches.map((patch) => patch.offset)).toEqual([4, 44]);
  expect(frame.patches[0]?.rgba).toEqual(new Uint8ClampedArray([0x99, 0x66, 0x33, 0xff]));
  for (const patch of frame.patches) expect(patch.rgba.buffer).toBe(packet);
});

it("rejects invalid delta references, dimensions, rows, alignment and lengths", () => {
  for (const [offset, value] of [[8, 3], [12, 0], [16, 961], [20, 0], [20, 4], [24, 5], [28, 3], [36, 4], [36, 48], [40, 8]]) {
    const packet = delta();
    new DataView(packet).setUint32(offset, value, true);
    expect(() => parsePreviewPackets(packet)).toThrow("Vorschauänderung");
  }
  expect(() => parsePreviewPackets(delta().slice(0, 16))).toThrow("Vorschauänderung");
  expect(() => parsePreviewPackets(delta().slice(0, -1))).toThrow("Vorschauänderung");
  const trailing = new ArrayBuffer(49);
  new Uint8Array(trailing).set(new Uint8Array(delta()));
  expect(() => parsePreviewPackets(trailing)).toThrow("Vorschauänderungslänge");
});
