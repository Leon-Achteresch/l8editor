import type { Bus, Mixer } from "../types/synth";

export const RATE = 48_000;
const TABLE = 2048;
const OCTAVES = 10;
const LOWEST = 20;

export const toIndex = (time: number) => Math.round(time * RATE);
export const fromMidi = (note: number) => 440 * 2 ** ((note - 69) / 12);

export const createBus = (length: number): Bus => ({ left: new Float32Array(length), right: new Float32Array(length) });

export function createMixer(length: number): Mixer {
  return { length, music: createBus(length), drums: createBus(length), effects: createBus(length), room: createBus(length), duck: new Float32Array(length).fill(1) };
}

export function createNoise(seed: number): () => number {
  let state = (Math.imul(seed + 1, 0x9e3779b1) ^ 0x5bd1e995) | 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return state / 2147483648;
  };
}

const HARMONICS: Record<string, (n: number) => number> = {
  saw: (n) => (2 / Math.PI) * (n % 2 ? 1 : -1) / n,
  square: (n) => (n % 2 ? 4 / Math.PI / n : 0),
  triangle: (n) => (n % 2 ? ((8 / Math.PI ** 2) * (((n - 1) / 2) % 2 ? -1 : 1)) / (n * n) : 0),
  sine: (n) => (n === 1 ? 1 : 0),
};

const tables = new Map<string, Float32Array[]>();

function buildTables(wave: string): Float32Array[] {
  const partial = HARMONICS[wave];
  return Array.from({ length: OCTAVES }, (_, octave) => {
    const table = new Float32Array(TABLE + 1);
    const most = wave === "sine" ? 1 : Math.min(400, Math.floor(RATE * 0.42 / (LOWEST * 2 ** (octave + 1))));
    for (let harmonic = 1; harmonic <= most; harmonic++) {
      const size = partial(harmonic) * Math.cos((harmonic / (most + 1)) * Math.PI * 0.5);
      if (size === 0) continue;
      for (let index = 0; index <= TABLE; index++) table[index] += size * Math.sin((2 * Math.PI * harmonic * index) / TABLE);
    }
    return table;
  });
}

export function waveTable(wave: string, frequency: number): Float32Array {
  const known = tables.get(wave) ?? buildTables(wave);
  tables.set(wave, known);
  return known[Math.min(OCTAVES - 1, Math.max(0, Math.floor(Math.log2(Math.max(LOWEST, frequency) / LOWEST))))];
}

export function readTable(table: Float32Array, phase: number): number {
  const at = phase * TABLE;
  const index = at | 0;
  return table[index] + (table[index + 1] - table[index]) * (at - index);
}

export interface Filter {
  low: number;
  band: number;
  high: number;
  run: (input: number) => void;
  tune: (frequency: number, resonance: number) => void;
}

export function createFilter(frequency = 1000, resonance = 0.7): Filter {
  let [first, second, g, k, scale] = [0, 0, 0, 0, 0];
  const filter: Filter = {
    low: 0,
    band: 0,
    high: 0,
    tune(cutoff, q) {
      g = Math.tan(Math.PI * Math.min(0.45, Math.max(8, cutoff) / RATE));
      k = 1 / q;
      scale = 1 / (1 + g * (g + k));
    },
    run(input) {
      const high = (input - (k + g) * first - second) * scale;
      const band = g * high + first;
      const low = g * band + second;
      first = g * high + band;
      second = g * band + low;
      filter.high = high;
      filter.band = band;
      filter.low = low;
    },
  };
  filter.tune(frequency, resonance);
  return filter;
}

export function addTo(bus: Bus, index: number, value: number, pan: number): void {
  if (index < 0 || index >= bus.left.length) return;
  const angle = (Math.min(1, Math.max(-1, pan)) + 1) * Math.PI * 0.25;
  bus.left[index] += value * Math.cos(angle) * Math.SQRT2;
  bus.right[index] += value * Math.sin(angle) * Math.SQRT2;
}

export const soft = (value: number) => Math.tanh(value);
