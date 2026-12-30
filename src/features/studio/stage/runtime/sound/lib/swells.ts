import type { Bus } from "../types/synth";
import { createFilter, createNoise, RATE, readTable, toIndex, waveTable } from "./dsp";

const CONTROL = 32;

export interface Swell {
  start: number;
  length: number;
  gain: number;
  from: number;
  to: number;
  tone?: number;
  shape?: number;
  width?: number;
  room?: number;
}

export function playSwell(bus: Bus, room: Bus, { start, length, gain, from, to, tone = 0, shape = 2.4, width = 0.7, room: send = 0.25 }: Swell): void {
  const first = toIndex(start);
  const count = toIndex(length);
  const noise = [createNoise(first + 3), createNoise(first + 11)];
  const filters = [createFilter(from, 1.3), createFilter(from, 1.3)];
  const table = waveTable("saw", Math.max(40, tone * 2));
  const phases = [0, 0.33, 0.61];
  const release = Math.min(count, toIndex(0.03));
  for (let index = 0; index < count; index++) {
    const at = first + index;
    const progress = index / count;
    if (index % CONTROL === 0) filters.forEach((filter) => filter.tune(from * (to / from) ** progress, 1.3));
    let pitched = 0;
    if (tone > 0) {
      const pitch = tone * 2 ** (progress * 1.0);
      for (let voice = 0; voice < 3; voice++) {
        phases[voice] = (phases[voice] + (pitch * (1 + (voice - 1) * 0.007)) / RATE) % 1;
        pitched += readTable(table, phases[voice]) * 0.32;
      }
    }
    if (at < 0 || at >= bus.left.length) continue;
    const level = gain * progress ** shape * Math.min(1, (count - index) / release);
    filters[0].run(noise[0]() + pitched);
    filters[1].run(noise[1]() + pitched);
    const middle = (filters[0].band + filters[1].band) / 2;
    const left = (middle + (filters[0].band - middle) * width) * level;
    const right = (middle + (filters[1].band - middle) * width) * level;
    bus.left[at] += left;
    bus.right[at] += right;
    room.left[at] += left * send;
    room.right[at] += right * send;
  }
}
