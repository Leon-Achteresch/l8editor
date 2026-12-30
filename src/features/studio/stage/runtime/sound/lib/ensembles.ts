import { between, random } from "../../motion/lib/noise";
import type { MoodName } from "../types/sound";
import type { Beat, Mixer, MusicPlan } from "../types/synth";
import { fromMidi } from "./dsp";
import { playDrum, playKey, playTone } from "./instruments";
import { MOODS } from "./moods";
import { playSwell } from "./swells";

type Player = (mixer: Mixer, beat: Beat, index: number) => void;

const bassNote = (beat: Pick<Beat, "chord">, low = 36) => low + ((beat.chord.root - low) % 12 + 12) % 12;
const above = (level: number, threshold: number, full = threshold + 0.25) => Math.min(1, Math.max(0, (level - threshold) / (full - threshold)));
const human = (seed: string, amount: number) => between(seed, 1 - amount, 1 + amount);

function pad(mixer: Mixer, notes: number[], start: number, length: number, { gain, cutoff, attack = 0.5, release = 0.9, voices = 5, spread = 0.007, sweep = 0, room = 0.45, vibrato = 0, wave = "saw" as const }: { gain: number; cutoff: number; attack?: number; release?: number; voices?: number; spread?: number; sweep?: number; room?: number; vibrato?: number; wave?: "saw" | "triangle" | "square" }) {
  notes.forEach((note, index) => playTone(mixer.music, mixer.room, { start, length, frequency: fromMidi(note), gain: gain / Math.sqrt(notes.length), pan: notes.length > 1 ? (index / (notes.length - 1) - 0.5) * 0.7 : 0, attack: Math.min(attack, length * 0.6), release, sustain: 0.9, decay: 1, voices, spread, cutoff, sweep, sweepTime: 0.8, room, vibrato, wave }));
}

function bass(mixer: Mixer, start: number, length: number, note: number, gain: number, { cutoff = 420, sweep = 500, drive = 0.6, wave = "saw" as "saw" | "sine" | "square" } = {}) {
  playTone(mixer.music, mixer.room, { start, length, frequency: fromMidi(note), gain, attack: 0.008, release: 0.12, decay: 0.35, sustain: 0.65, cutoff, sweep, sweepTime: 0.09, drive, wave, room: 0.03 });
}

const warm: Player = (mixer, beat, index) => {
  const { time, length, step, intensity: level, voicing, chordStart, chordLength } = beat;
  if (chordStart) pad(mixer, voicing, time - 0.05, chordLength, { gain: 0.1 + 0.08 * level, cutoff: 700 + 900 * level });
  if (step === 0) voicing.forEach((note, voice) => playKey(mixer.music, mixer.room, { start: time + voice * 0.014, note, gain: 0.12 * human(`w${index}${voice}`, 0.12), pan: (voice - 1.5) * 0.25, length, bright: 0.55 + level * 0.4 }));
  else if (step === 2) voicing.slice(1).forEach((note, voice) => playKey(mixer.music, mixer.room, { start: time + length / 2 + voice * 0.01, note, gain: 0.08, pan: (voice - 1) * 0.3, bright: 0.5 + level * 0.3 }));
  if (level > 0.4 && random(`melodie${index}`) > 0.45) playKey(mixer.music, mixer.room, { start: time + (random(`off${index}`) > 0.5 ? length / 2 : 0), note: voicing[Math.floor(random(`ton${index}`) * voicing.length)] + 12, gain: 0.07 * above(level, 0.4), pan: 0.25, bright: 0.6, room: 0.5 });
  if (step === 0 || (step === 2 && level > 0.5)) bass(mixer, time, length * (step === 0 ? 1.6 : 0.8), bassNote(beat), 0.2 * above(level, 0.15), { cutoff: 260, sweep: 260, drive: 0.3 });
  if (step % 2 === 0) playDrum(mixer, time, "softKick", { gain: 0.42 * above(level, 0.35) });
  else playDrum(mixer, time, "snap", { gain: 0.2 * above(level, 0.45), pan: 0.1 });
  [0, 0.5].forEach((part, place) => playDrum(mixer, time + (part + (place ? 0.04 : 0)) * length, "shaker", { gain: (place ? 0.1 : 0.06) * above(level, 0.4) * human(`s${index}${place}`, 0.2), pan: -0.35 }));
};

const elegant: Player = (mixer, beat, index) => {
  const { time, length, step, intensity: level, voicing, chordStart, chordLength } = beat;
  if (chordStart) {
    pad(mixer, voicing, time - 0.1, chordLength, { gain: 0.12 + 0.1 * level, cutoff: 900 + 1100 * level, attack: 0.9, release: 1.3, vibrato: 0.0025 });
    pad(mixer, [bassNote(beat, 36)], time, chordLength, { gain: 0.13 * above(level, 0.1), cutoff: 300, attack: 0.4, voices: 3 });
  }
  const pattern = [0, 2, 1, 3];
  const note = voicing[pattern[(index * 2) % 4]];
  playKey(mixer.music, mixer.room, { start: time, note: note + 12, gain: 0.1 * human(`e${index}`, 0.15), pan: -0.2, bright: 0.45 + level * 0.3, length, room: 0.55 });
  if (level > 0.3) playKey(mixer.music, mixer.room, { start: time + length / 2, note: voicing[pattern[(index * 2 + 1) % 4]] + 12, gain: 0.065, pan: 0.25, bright: 0.4, room: 0.6 });
  if (step === 3 && level > 0.5) playKey(mixer.music, mixer.room, { start: time + length * 0.75, note: voicing[3] + 24, gain: 0.04, pan: 0.5, bright: 0.3, kind: "bell", room: 0.9 });
  if (step === 0) playDrum(mixer, time, "softKick", { gain: 0.3 * above(level, 0.55) });
  playDrum(mixer, time + length / 2, "shaker", { gain: 0.05 * above(level, 0.6), pan: 0.3 });
};

const driving: Player = (mixer, beat, index) => {
  const { time, length, step, intensity: level, voicing, chordStart, chordLength } = beat;
  if (chordStart) pad(mixer, voicing, time, chordLength, { gain: 0.17 + 0.08 * level, cutoff: 900 + 3800 * level, attack: 0.08, release: 0.35, spread: 0.011 });
  playDrum(mixer, time, "kick", { gain: 0.72 * above(level, 0.3, 0.45) });
  if (step % 2 === 1) playDrum(mixer, time, "clap", { gain: 0.34 * above(level, 0.45) });
  [0, 0.25, 0.5, 0.75].forEach((part, place) => {
    const start = time + part * length;
    const root = bassNote(beat, 33);
    if (place > 0) bass(mixer, start, length * 0.2, place === 3 && step === 3 ? root + 7 : root, 0.26 * above(level, 0.2, 0.4), { cutoff: 260 + 420 * level, sweep: 900 * level, drive: 1 });
    playDrum(mixer, start, place === 2 ? "openHat" : "hat", { gain: (place === 2 ? 0.16 : 0.1) * above(level, 0.5) * human(`h${index}${place}`, 0.2), pan: 0.25 });
    const climb = [0, 1, 2, 3, 2, 1, 3, 2][(index * 4 + place) % 8];
    playKey(mixer.music, mixer.room, { start, note: voicing[climb] + 12, gain: 0.085 * above(level, 0.35), pan: Math.sin(index * 4 + place) * 0.5, bright: 0.4 + level * 0.7, kind: "pluck", room: 0.4 });
  });
};

const playful: Player = (mixer, beat, index) => {
  const { time, length, step, intensity: level, voicing, chordStart, chordLength } = beat;
  if (chordStart) pad(mixer, voicing, time, chordLength, { gain: 0.08, cutoff: 900, wave: "triangle", voices: 3 });
  const swing = 0.56;
  const melody = [0, 2, 3, 1, 2, 0, 3, 2];
  playKey(mixer.music, mixer.room, { start: time, note: voicing[melody[(index * 2) % 8]] + 12, gain: 0.17 * human(`p${index}`, 0.12), pan: -0.25, kind: "marimba", room: 0.25 });
  if (random(`hupf${index}`) > 0.25) playKey(mixer.music, mixer.room, { start: time + swing * length, note: voicing[melody[(index * 2 + 1) % 8]] + 12, gain: 0.12, pan: 0.25, kind: "marimba", room: 0.25 });
  voicing.slice(0, 3).forEach((note) => playKey(mixer.music, mixer.room, { start: time + swing * length, note, gain: 0.055 * above(level, 0.3), pan: 0.4, bright: 0.6, kind: "pluck" }));
  if (step % 2 === 0) bass(mixer, time, length * 0.45, bassNote(beat) + (step === 2 ? 7 : 0) - (step === 2 && bassNote(beat) > 42 ? 12 : 0), 0.3 * above(level, 0.15), { cutoff: 380, sweep: 500, drive: 0.3 });
  if (step % 2 === 0) playDrum(mixer, time, "softKick", { gain: 0.6 * above(level, 0.3) });
  else playDrum(mixer, time, level > 0.6 ? "clap" : "snap", { gain: 0.26 * above(level, 0.35) });
  playDrum(mixer, time + swing * length, "hat", { gain: 0.09 * above(level, 0.45), pan: 0.3 });
  playDrum(mixer, time, "shaker", { gain: 0.07 * above(level, 0.5), pan: -0.3 });
};

const epic: Player = (mixer, beat, index) => {
  const { time, length, step, intensity: level, voicing, chordStart, chordLength } = beat;
  const root = bassNote(beat, 33);
  if (chordStart) {
    pad(mixer, voicing, time - 0.05, chordLength, { gain: 0.15 + 0.16 * level, cutoff: 700 + 4200 * level, attack: 0.45 - 0.25 * level, release: 1, voices: 7, spread: 0.009, vibrato: 0.003, room: 0.55 });
    pad(mixer, voicing.map((note) => note + 12), time, chordLength, { gain: 0.13 * above(level, 0.55), cutoff: 2600 + 1800 * level, attack: 0.3, voices: 5, vibrato: 0.004, room: 0.7 });
    pad(mixer, [root, root + 12], time, chordLength, { gain: 0.24 * above(level, 0.12, 0.6), cutoff: 260 + 260 * level, attack: 0.12, voices: 5, room: 0.2 });
    brass(mixer, root, voicing, time, chordLength, above(level, 0.6));
  }
  const parts = level > 0.5 ? 4 : 2;
  for (let part = 0; part < parts; part++) {
    const start = time + (part / parts) * length;
    const accent = part === 0 ? 1 : 0.66;
    const note = root + 12 + (parts === 4 ? [0, 0, 7, 0] : [0, 7])[part] + (step === 3 && part === parts - 1 ? 1 : 0);
    playTone(mixer.music, mixer.room, { start, length: 0.07, frequency: fromMidi(note), gain: 0.27 * accent * above(level, 0.18, 0.6) * human(`o${index}${part}`, 0.1), attack: 0.006, release: 0.12, decay: 0.07, sustain: 0.3, voices: 5, spread: 0.008, cutoff: 700 + 2400 * level, sweep: 2800 * level, sweepTime: 0.05, room: 0.25 });
    playDrum(mixer, start, "hat", { gain: 0.13 * accent * above(level, 0.62), pan: 0.3 });
  }
  if (step === 0 && chordStart) playDrum(mixer, time, "cymbal", { gain: 0.16 * above(level, 0.6), pan: -0.2 });
  if (step === 0) playDrum(mixer, time, "boom", { gain: 0.62 * above(level, 0.3, 0.7) });
  const hits = level > 0.75 ? [0, 0.5, 0.75] : level > 0.5 ? [0, 0.5] : [0];
  hits.forEach((part, place) => playDrum(mixer, time + part * length, "taiko", { gain: (place === 0 ? 0.62 : 0.36) * above(level, 0.34, 0.7) * human(`t${index}${place}`, 0.14), pan: place === 0 ? 0 : place === 1 ? -0.45 : 0.45 }));
  if (step % 2 === 1) playDrum(mixer, time, "clap", { gain: 0.3 * above(level, 0.72), pan: 0.05 });
};

const dark: Player = (mixer, beat, index) => {
  const { time, length, step, intensity: level, voicing, chordStart, chordLength } = beat;
  const root = bassNote(beat, 31);
  if (chordStart) {
    pad(mixer, [root, root + 7, root + 12], time - 0.1, chordLength, { gain: 0.3, cutoff: 240 + 500 * level, attack: 1.2, release: 1.6, voices: 7, spread: 0.012 });
    pad(mixer, voicing, time, chordLength, { gain: 0.1 * above(level, 0.25), cutoff: 1100 + 700 * level, attack: 1.4, release: 1.4, vibrato: 0.004 });
  }
  if (step === 0) playDrum(mixer, time, "boom", { gain: 0.45 * above(level, 0.2) });
  if (level > 0.45) playDrum(mixer, time + length / 2, "taiko", { gain: 0.24 * above(level, 0.45) * human(`d${index}`, 0.2), pan: step % 2 ? 0.4 : -0.4 });
  playKey(mixer.music, mixer.room, { start: time, note: voicing[(index * 3) % 4] + 12, gain: 0.05 * above(level, 0.3), pan: Math.sin(index) * 0.6, bright: 0.4, kind: "bell", room: 0.9 });
};

const calm: Player = (mixer, beat, index) => {
  const { time, length, intensity: level, voicing, chordStart, chordLength } = beat;
  if (chordStart) {
    pad(mixer, voicing, time - 0.1, chordLength, { gain: 0.17, cutoff: 700 + 700 * level, attack: 1.3, release: 1.8, vibrato: 0.002 });
    pad(mixer, [bassNote(beat)], time, chordLength, { gain: 0.12, cutoff: 240, attack: 0.8, voices: 3 });
  }
  if (random(`ruhe${index}`) < 0.35 + level * 0.4) playKey(mixer.music, mixer.room, { start: time + (index % 3 === 2 ? length / 2 : 0), note: voicing[Math.floor(random(`r${index}`) * 4)] + 12, gain: 0.1, pan: between(`rp${index}`, -0.4, 0.4), bright: 0.4, room: 0.7 });
};

const PLAYERS: Record<MoodName, Player> = { warm, elegant, driving, playful, epic, dark, calm };
const LAST_HIT = 1.3;
const HEAVY = new Set<MoodName>(["epic", "dark", "driving"]);

function brass(mixer: Mixer, root: number, voicing: number[], time: number, length: number, level: number): void {
  [root + 12, root + 19, ...voicing.slice(0, 2)].forEach((note, index) => playTone(mixer.music, mixer.room, { start: time, length: length * 0.86, frequency: fromMidi(note), gain: 0.17 * level, pan: (index - 1.5) * 0.35, attack: 0.07, release: 0.4, decay: 0.7, sustain: 0.62, voices: 5, spread: 0.01, cutoff: 420, sweep: 2200 * level, sweepTime: 0.7, drive: 1.3, room: 0.5 }));
}

function accent(mixer: Mixer, mood: MoodName, beat: Pick<Beat, "chord" | "voicing">, time: number, level: number, length: number): void {
  const root = bassNote(beat, 33);
  if (!HEAVY.has(mood)) {
    playDrum(mixer, time, "softKick", { gain: 0.6 * level });
    playDrum(mixer, time, "cymbal", { gain: 0.16 * level, pan: 0.2 });
    [root + 12, ...beat.voicing, beat.voicing[0] + 12].forEach((note, index) => playKey(mixer.music, mixer.room, { start: time + index * 0.012, note, gain: 0.12 * level, pan: (index - 2.5) * 0.2, length, bright: 0.7, room: 0.5, kind: mood === "playful" ? "marimba" : "piano" }));
    return;
  }
  playDrum(mixer, time, "boom", { gain: 1.05 * level });
  playDrum(mixer, time, "taiko", { gain: 0.8 * level });
  playDrum(mixer, time, "cymbal", { gain: 0.34 * level, pan: 0.15 });
  [root - 12, root, root + 12, root + 19].forEach((note, index) => playTone(mixer.music, mixer.room, { start: time, length: length * 0.7, frequency: fromMidi(note), gain: 0.3 * level, pan: (index - 1.5) * 0.3, attack: 0.025, release: 1.2, decay: 1.1, sustain: 0.45, voices: 7, spread: 0.013, cutoff: 260, sweep: 3000 * level, sweepTime: 0.55, drive: 2, room: 0.55 }));
}

export function playMusic(mixer: Mixer, mood: MoodName, plan: MusicPlan): void {
  const play = PLAYERS[mood];
  plan.beats.forEach((beat, index) => play(mixer, beat, index));
  const heavy = HEAVY.has(mood);
  plan.hits.forEach((time) => {
    const beat = plan.beats.find((entry) => Math.abs(entry.time - time) < 0.02) ?? plan.beats[plan.beats.length - 1];
    const level = 0.55 + 0.45 * plan.intensity(time);
    swellInto(mixer, time, heavy ? 1.6 : 0.8, (heavy ? 0.3 : 0.12) * level, plan.beats[0].time, heavy);
    accent(mixer, mood, beat, time, level, 1.8);
  });
  finish(mixer, mood, plan, heavy);
}

function swellInto(mixer: Mixer, time: number, length: number, gain: number, earliest: number, heavy: boolean): void {
  const start = Math.max(earliest, time - length);
  if (time - start < 0.25) return;
  playSwell(mixer.effects, mixer.room, { start, length: time - start, gain, from: heavy ? 260 : 1800, to: heavy ? 7200 : 9000, tone: heavy ? 73 : 0, shape: 2.8 });
}

function finish(mixer: Mixer, mood: MoodName, { beats, final, intensity, end }: MusicPlan, heavy: boolean): void {
  const level = 0.6 + 0.4 * intensity(final.time);
  const { voicing, chord, time, length } = final;
  swellInto(mixer, time, heavy ? 2 : 1, (heavy ? 0.36 : 0.1) * level, beats[0].time, heavy);
  accent(mixer, mood, { chord, voicing }, time, heavy ? level * LAST_HIT : level, length);
  const root = bassNote({ chord }, 36);
  pad(mixer, [root, ...voicing, ...(heavy ? voicing.map((note) => note + 12) : [])], time, length * 0.62, { gain: heavy ? 0.4 * level : 0.2, cutoff: heavy ? 3200 : 1100, attack: 0.04, release: length * 0.7, voices: heavy ? 7 : 4, room: 0.7, vibrato: 0.002 });
  if (heavy && mood === "epic") [0.5, 1].forEach((part) => { if (time + part < end - 0.6) playDrum(mixer, time + part, "taiko", { gain: 0.3 * level * (1 - part * 0.4), pan: part > 0.6 ? 0.4 : -0.4 }); });
}

export const moodNames = Object.keys(MOODS) as MoodName[];
