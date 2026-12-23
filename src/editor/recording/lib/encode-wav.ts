const HEADER_BYTES = 44;
const BYTES_PER_SAMPLE = 2;
const FULL_SCALE = 32767;

export function encodeWav(samples: Float32Array, rate: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(HEADER_BYTES + samples.length * BYTES_PER_SAMPLE);
  const view = new DataView(bytes.buffer);
  const literal = (at: number, value: string) => { for (let index = 0; index < value.length; index++) view.setUint8(at + index, value.charCodeAt(index)); };
  const dataBytes = samples.length * BYTES_PER_SAMPLE;
  literal(0, "RIFF"); view.setUint32(4, HEADER_BYTES - 8 + dataBytes, true); literal(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * BYTES_PER_SAMPLE, true);
  view.setUint16(32, BYTES_PER_SAMPLE, true); view.setUint16(34, BYTES_PER_SAMPLE * 8, true);
  literal(36, "data"); view.setUint32(40, dataBytes, true);
  for (let index = 0; index < samples.length; index++) {
    view.setInt16(HEADER_BYTES + index * BYTES_PER_SAMPLE, Math.round(Math.max(-1, Math.min(1, samples[index])) * FULL_SCALE), true);
  }
  return bytes;
}

export function mixToMono(channels: Float32Array[]): Float32Array {
  const [first, ...others] = channels;
  if (!first) return new Float32Array();
  if (!others.length) return first;
  return first.map((sample, index) => others.reduce((sum, channel) => sum + channel[index], sample) / channels.length);
}
