export function editorPixelsPacket(width = 2, height = 1) {
  const packet = new ArrayBuffer(12 + width * height * 4);
  const view = new DataView(packet);
  [0x38465245, width, height].forEach((value, index) => view.setUint32(index * 4, value, true));
  return packet;
}
