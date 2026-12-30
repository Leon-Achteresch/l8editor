import type { Bus, Mixer } from "../types/synth";
import { createFilter, RATE, toIndex } from "./dsp";

const DELAYS = [1687, 2053, 2389, 2803, 3331, 3793, 4297, 4801];
const TARGET_LUFS = -16;
const CEILING = 10 ** (-1.6 / 20);
const MOST_LIMITING = 10 ** (5 / 20);
const BLOCK = 0.4;
const HOP = 0.1;
const LOOKAHEAD = 0.004;
const RELEASE = 0.09;
const AIR_FROM = 2600;
const AIR = 0.75;

export function addRoom(bus: Bus, room: Bus, seconds: number, damping: number): void {
  const lines = DELAYS.map((delay) => new Float32Array(delay));
  const places = DELAYS.map(() => 0);
  const lows = DELAYS.map(() => 0);
  const falls = DELAYS.map((delay) => 10 ** ((-3 * delay) / RATE / seconds));
  const taps = new Float32Array(DELAYS.length);
  const cut = createFilter(170, 0.7);
  const cutRight = createFilter(170, 0.7);
  for (let index = 0; index < bus.left.length; index++) {
    cut.run(room.left[index]);
    cutRight.run(room.right[index]);
    let sum = 0;
    for (let line = 0; line < DELAYS.length; line++) {
      const value = lines[line][places[line]];
      lows[line] += (value - lows[line]) * damping;
      taps[line] = lows[line] * falls[line];
      sum += taps[line];
    }
    const shared = (sum * 2) / DELAYS.length;
    let [left, right] = [0, 0];
    for (let line = 0; line < DELAYS.length; line++) {
      const input = line % 2 ? cutRight.high : cut.high;
      lines[line][places[line]] = taps[line] - shared + input * 0.42;
      places[line] = (places[line] + 1) % DELAYS[line];
      if (line % 2) right += taps[line] * (line % 4 === 1 ? 1 : -1);
      else left += taps[line] * (line % 4 === 0 ? 1 : -1);
    }
    bus.left[index] += left * 0.62;
    bus.right[index] += right * 0.62;
  }
}

function weigh(samples: Float32Array): Float32Array {
  const shelf = biquad(1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585);
  const pass = biquad(1, -2, 1, -1.99004745483398, 0.99007225036621);
  return samples.map((value) => pass(shelf(value)));
}

function biquad(b0: number, b1: number, b2: number, a1: number, a2: number): (input: number) => number {
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  return (input) => {
    const output = b0 * input + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    [x2, x1, y2, y1] = [x1, input, y1, output];
    return output;
  };
}

export function loudness({ left, right }: Bus): number {
  const [a, b] = [weigh(left), weigh(right)];
  const [block, hop] = [toIndex(BLOCK), toIndex(HOP)];
  const powers: number[] = [];
  for (let start = 0; start === 0 || start + block <= a.length; start += hop) {
    let sum = 0;
    const end = Math.min(a.length, start + block);
    for (let index = start; index < end; index++) sum += a[index] * a[index] + b[index] * b[index];
    powers.push(sum / Math.max(1, end - start));
  }
  const level = (power: number) => -0.691 + 10 * Math.log10(Math.max(1e-12, power));
  const mean = (list: number[]) => list.reduce((sum, value) => sum + value, 0) / Math.max(1, list.length);
  const loud = powers.filter((power) => level(power) > -70);
  if (loud.length === 0) return -Infinity;
  const gate = level(mean(loud)) - 10;
  return level(mean(loud.filter((power) => level(power) > gate)));
}

const peakOf = ({ left, right }: Bus) => left.reduce((most, value, index) => Math.max(most, Math.abs(value), Math.abs(right[index])), 0);

function limit(bus: Bus, gain: number): void {
  const { left, right } = bus;
  const ahead = toIndex(LOOKAHEAD);
  const count = left.length;
  const needed = new Float32Array(count);
  for (let index = 0; index < count; index++) {
    const before = Math.max(0, index - 1);
    const peak = Math.max(Math.abs(left[index]), Math.abs(right[index]), Math.abs((left[index] + left[before]) * 0.6), Math.abs((right[index] + right[before]) * 0.6)) * gain;
    needed[index] = peak > CEILING ? CEILING / peak : 1;
  }
  const lowest = new Float32Array(count).fill(1);
  const queue: number[] = [];
  let head = 0;
  for (let index = 0; index < count + ahead; index++) {
    if (index < count) {
      while (queue.length > head && needed[queue[queue.length - 1]] >= needed[index]) queue.pop();
      queue.push(index);
    }
    const at = index - ahead;
    if (at < 0) continue;
    while (queue[head] < at - ahead) head += 1;
    lowest[at] = needed[queue[head]];
  }
  const release = Math.exp(-1 / (RELEASE * RATE));
  let held = 1;
  let smooth = 0;
  const window = new Float32Array(ahead).fill(1);
  smooth = ahead;
  for (let index = 0; index < count; index++) {
    held = Math.min(lowest[index], 1 - (1 - held) * release);
    const slot = index % ahead;
    smooth += held - window[slot];
    window[slot] = held;
    const level = Math.min(smooth / ahead, needed[index]) * gain;
    left[index] *= level;
    right[index] *= level;
  }
}

function fadeEdges({ left, right }: Bus): void {
  const count = Math.min(toIndex(0.02), Math.floor(left.length / 2));
  for (let index = 0; index < count; index++) {
    const share = 0.5 - 0.5 * Math.cos((Math.PI * index) / count);
    const last = left.length - 1 - index;
    left[last] *= share;
    right[last] *= share;
    if (index < 96) {
      left[index] *= index / 96;
      right[index] *= index / 96;
    }
  }
}

export function mixDown({ music, drums, effects, room, duck }: Mixer, seconds: number): Float32Array<ArrayBuffer> {
  const count = music.left.length;
  const bus: Bus = { left: new Float32Array(count), right: new Float32Array(count) };
  for (let index = 0; index < count; index++) {
    bus.left[index] = music.left[index] * duck[index];
    bus.right[index] = music.right[index] * duck[index];
  }
  addRoom(bus, room, seconds, 0.42);
  const [floorLeft, floorRight] = [createFilter(26, 0.7), createFilter(26, 0.7)];
  const [airLeft, airRight] = [createFilter(AIR_FROM, 0.6), createFilter(AIR_FROM, 0.6)];
  for (let index = 0; index < count; index++) {
    floorLeft.run(bus.left[index] + drums.left[index] + effects.left[index]);
    floorRight.run(bus.right[index] + drums.right[index] + effects.right[index]);
    airLeft.run(floorLeft.high);
    airRight.run(floorRight.high);
    bus.left[index] = floorLeft.high + airLeft.high * AIR;
    bus.right[index] = floorRight.high + airRight.high * AIR;
  }
  const peak = peakOf(bus);
  if (peak > 1e-5) {
    const wanted = 10 ** ((TARGET_LUFS - loudness(bus)) / 20);
    limit(bus, Math.min(wanted, (CEILING * MOST_LIMITING) / peak));
    const missing = 10 ** ((TARGET_LUFS - loudness(bus)) / 20);
    if (missing > 1.06) limit(bus, Math.min(missing, 1.5));
  }
  fadeEdges(bus);
  const result = new Float32Array(count * 2);
  for (let index = 0; index < count; index++) {
    result[index * 2] = bus.left[index];
    result[index * 2 + 1] = bus.right[index];
  }
  return result;
}
