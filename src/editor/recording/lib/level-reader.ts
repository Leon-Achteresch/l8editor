import type { LevelReader } from "../types/recording";

const QUIETEST_DB = -60;
const SMALLEST_PEAK = 1e-6;

export function readLevels(stream: MediaStream): LevelReader {
  const context = new AudioContext();
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  return {
    read: () => {
      analyser.getFloatTimeDomainData(samples);
      const peak = samples.reduce((loudest, sample) => Math.max(loudest, Math.abs(sample)), 0);
      const level = Math.max(0, 1 - 20 * Math.log10(Math.max(peak, SMALLEST_PEAK)) / QUIETEST_DB);
      return { peak, level: Math.min(1, level) };
    },
    close: () => { source.disconnect(); void context.close(); },
  };
}
