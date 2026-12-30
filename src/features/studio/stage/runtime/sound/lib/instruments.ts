import type { Bus, Mixer, Tone } from "../types/synth";
import { addTo, createFilter, createNoise, fromMidi, RATE, readTable, toIndex, waveTable } from "./dsp";

const CONTROL = 16;
const TAIL = 0.004;

function envelope(time: number, length: number, attack: number, decay: number, sustain: number, release: number): number {
  const rising = time < attack ? time / attack : 1;
  const body = time < attack ? 1 : sustain + (1 - sustain) * Math.exp(-(time - attack) / Math.max(0.001, decay));
  const falling = time > length ? Math.exp(-(time - length) / Math.max(0.002, release * 0.35)) : 1;
  return rising * rising * (3 - 2 * rising) * body * falling;
}

export function playTone(bus: Bus, room: Bus, tone: Tone): void {
  const { start, length, frequency, gain, pan = 0, attack = 0.01, release = 0.2, decay = 0.3, sustain = 0.7, voices = 1, spread = 0.006, wave = "saw", cutoff = 3000, sweep = 0, sweepTime = 0.2, resonance = 0.75, drive = 0, vibrato = 0, room: send = 0.2 } = tone;
  if (gain <= 0.0005 || length <= 0) return;
  const from = toIndex(start);
  const count = Math.min(bus.left.length - from, toIndex(length + release * 1.6));
  if (count <= 0) return;
  const seeds = createNoise(Math.round(frequency * 13 + start * 977));
  const table = waveTable(wave, frequency * (1 + spread));
  const parts = Array.from({ length: voices }, (_, index) => {
    const place = voices === 1 ? 0 : (index / (voices - 1)) * 2 - 1;
    return { phase: (seeds() + 1) / 2, step: (frequency * (1 + place * spread)) / RATE, pan: pan + place * 0.75 * (voices > 1 ? 1 : 0), left: 0, right: 0 };
  });
  const filters = [createFilter(cutoff, resonance), createFilter(cutoff, resonance)];
  const filtered = wave !== "sine";
  for (const part of parts) {
    const angle = (Math.min(1, Math.max(-1, part.pan)) + 1) * Math.PI * 0.25;
    part.left = Math.cos(angle) * Math.SQRT2;
    part.right = Math.sin(angle) * Math.SQRT2;
  }
  const level = gain / Math.sqrt(voices);
  let current = 0;
  let next = 0;
  let bend = 1;
  for (let index = 0; index < count; index++) {
    if (index % CONTROL === 0) {
      const time = index / RATE;
      current = next;
      next = envelope(time + CONTROL / RATE, length, attack, decay, sustain, release) * level;
      if (index === 0) current = 0;
      bend = vibrato > 0 ? 1 + vibrato * Math.min(1, time / 0.5) * Math.sin(2 * Math.PI * 5.2 * time) : 1;
      const open = cutoff + sweep * (time < attack ? time / attack : Math.exp(-(time - attack) / sweepTime));
      if (filtered) for (const filter of filters) filter.tune(open, resonance);
    }
    const amount = current + ((next - current) * (index % CONTROL)) / CONTROL;
    if (from + index < 0) continue;
    let [left, right] = [0, 0];
    for (const part of parts) {
      part.phase += part.step * bend;
      if (part.phase >= 1) part.phase -= 1;
      const value = readTable(table, part.phase);
      left += value * part.left;
      right += value * part.right;
    }
    if (filtered) {
      filters[0].run(left);
      filters[1].run(right);
      left = filters[0].low;
      right = filters[1].low;
    }
    if (drive > 0) {
      left = Math.tanh(left * (1 + drive)) / (1 + drive * 0.45);
      right = Math.tanh(right * (1 + drive)) / (1 + drive * 0.45);
    }
    bus.left[from + index] += left * amount;
    bus.right[from + index] += right * amount;
    room.left[from + index] += left * amount * send;
    room.right[from + index] += right * amount * send;
  }
}

export interface Key {
  start: number;
  note: number;
  gain: number;
  pan?: number;
  length?: number;
  bright?: number;
  room?: number;
  kind?: "piano" | "marimba" | "bell" | "pluck";
}

const KEYS = {
  piano: { ratio: 1, depth: 1.7, bite: 0.09, decay: 1.5, second: 14, share: 0.05 },
  marimba: { ratio: 4, depth: 1.1, bite: 0.035, decay: 0.32, second: 10, share: 0.04 },
  bell: { ratio: 3.5, depth: 1.6, bite: 0.7, decay: 1.7, second: 5.4, share: 0.12 },
  pluck: { ratio: 2, depth: 2.4, bite: 0.07, decay: 0.42, second: 3, share: 0.1 },
};

export function playKey(bus: Bus, room: Bus, { start, note, gain, pan = 0, length = 0, bright = 1, room: send = 0.25, kind = "piano" }: Key): void {
  const { ratio, depth, bite, decay, second, share } = KEYS[kind];
  const frequency = fromMidi(note);
  const fade = decay * Math.min(1.4, Math.sqrt(330 / frequency)) + length * 0.4;
  const from = toIndex(start);
  const count = Math.min(bus.left.length - from, toIndex(fade * 6));
  const angle = (pan + 1) * Math.PI * 0.25;
  const [left, right] = [Math.cos(angle) * Math.SQRT2, Math.sin(angle) * Math.SQRT2];
  const omega = (2 * Math.PI * frequency) / RATE;
  const strength = depth * bright * Math.min(1.2, 420 / frequency + 0.25);
  let [body, tone] = [gain, strength];
  const [bodyFall, toneFall] = [Math.exp(-1 / (fade * RATE)), Math.exp(-1 / (bite * 4 * RATE))];
  for (let index = 0; index < count; index++) {
    const rise = Math.min(1, index / (RATE * TAIL));
    const value = (Math.sin(omega * index + tone * Math.sin(omega * ratio * index)) + share * tone * Math.sin(omega * second * index)) * body * rise;
    body *= bodyFall;
    tone *= toneFall;
    const at = from + index;
    if (at < 0) continue;
    bus.left[at] += value * left;
    bus.right[at] += value * right;
    room.left[at] += value * left * send;
    room.right[at] += value * right * send;
  }
}

interface DrumOptions {
  gain: number;
  pan?: number;
  room?: number;
}

function strike(bus: Bus, room: Bus, start: number, length: number, { gain, pan = 0, room: send = 0.1 }: DrumOptions, sound: (time: number, index: number) => number): void {
  if (gain <= 0.001) return;
  const from = toIndex(start);
  const count = Math.min(bus.left.length - from, toIndex(length));
  for (let index = 0; index < count; index++) {
    const ending = Math.min(1, (count - index) / 96);
    const value = sound(index / RATE, index) * gain * Math.min(1, index / 24) * ending;
    addTo(bus, from + index, value, pan);
    addTo(room, from + index, value * send, pan * 0.5);
  }
}

export function playDrum(mixer: Mixer, start: number, kind: "kick" | "softKick" | "taiko" | "boom" | "clap" | "snap" | "hat" | "openHat" | "shaker" | "cymbal", options: DrumOptions): void {
  const { drums, room } = mixer;
  const noise = createNoise(Math.round(start * 7919) + kind.length * 31);
  const filter = createFilter();
  const second = createFilter();
  let phase = 0;
  const sweep = (time: number, from: number, to: number, speed: number) => {
    phase += (2 * Math.PI * (to + (from - to) * Math.exp(-time * speed))) / RATE;
    return Math.sin(phase);
  };
  if (kind === "kick" || kind === "softKick") {
    const firm = kind === "kick" ? 1 : 0.5;
    filter.tune(2600, 0.7);
    strike(drums, room, start, 0.42, { room: 0.04, ...options }, (time) => {
      filter.run(noise());
      return Math.tanh(sweep(time, 130 + firm * 60, 47, 34) * Math.exp(-time * (kind === "kick" ? 8 : 11)) * (1 + firm * 0.6)) + filter.band * Math.exp(-time * 190) * 0.35 * firm;
    });
    duck(mixer, start, kind === "kick" ? 0.62 : 0.28);
  } else if (kind === "taiko") {
    filter.tune(420, 0.9);
    strike(drums, room, start, 0.9, { room: 0.34, ...options }, (time) => {
      filter.run(noise());
      return Math.tanh(sweep(time, 118, 56, 17) * Math.exp(-time * 6.4) * 1.5) + filter.low * Math.exp(-time * 24) * 1.5;
    });
  } else if (kind === "boom") {
    filter.tune(260, 0.7);
    strike(drums, room, start, 3, { room: 0.45, ...options }, (time) => {
      filter.run(noise());
      return Math.tanh(sweep(time, 84, 33, 7) * Math.exp(-time * 1.7) * 1.7) + filter.low * Math.exp(-time * 7) * 1.7;
    });
    duck(mixer, start, 0.5);
  } else if (kind === "clap" || kind === "snap") {
    filter.tune(kind === "clap" ? 1500 : 2300, kind === "clap" ? 1.1 : 2.6);
    strike(drums, room, start, 0.28, { room: 0.3, ...options }, (time) => {
      filter.run(noise());
      const bursts = kind === "clap" ? Math.max(...[0, 0.011, 0.023].map((at) => (time >= at ? Math.exp(-(time - at) * 210) : 0))) + 0.5 * Math.exp(-time * 19) : Math.exp(-time * 62);
      return filter.band * bursts * 1.5;
    });
  } else if (kind === "cymbal") {
    filter.tune(5200, 0.6);
    second.tune(9800, 0.8);
    strike(drums, room, start, 3.2, { room: 0.3, ...options }, (time) => {
      const hiss = noise();
      filter.run(hiss);
      second.run(hiss);
      return (filter.high * 0.35 + second.band * 0.3) * Math.exp(-time * 1.5);
    });
  } else {
    const [cut, speed, length] = kind === "hat" ? [8200, 62, 0.09] : kind === "openHat" ? [7600, 13, 0.32] : [6200, 38, 0.11];
    filter.tune(cut, 0.8);
    strike(drums, room, start, length, { room: 0.05, ...options }, (time) => {
      filter.run(noise());
      const shape = kind === "shaker" ? Math.min(1, time / 0.018) * Math.exp(-Math.max(0, time - 0.018) * speed) : Math.exp(-time * speed);
      return filter.high * shape * 0.6;
    });
  }
}

function duck({ duck: line, length }: Mixer, start: number, amount: number): void {
  const from = toIndex(start);
  const count = toIndex(0.34);
  for (let index = Math.max(0, -from); index < count && from + index < length; index++) {
    const time = index / RATE;
    const pressed = time < 0.012 ? time / 0.012 : Math.exp(-(time - 0.012) * 11) * (1 - index / count);
    line[from + index] = Math.min(line[from + index], 1 - amount * pressed);
  }
}
