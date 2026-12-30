import { between, random } from "../../motion/lib/noise";
import { withDefaults } from "../../scene/lib/names";
import type { SoundScore } from "../types/sound";
import type { Mixer } from "../types/synth";
import { addTo, createFilter, createNoise, RATE, toIndex } from "./dsp";
import { playKey } from "./instruments";
import { playSwell } from "./swells";

type Effects = Omit<SoundScore, "music">;

const SHORT = { gain: 1, pan: 0, pitch: 1 };
const SHIMMER_NOTES = [0, 4, 7, 11, 14, 16, 19, 23];

function checkTime(name: string, time: unknown): number {
  if (typeof time === "number" && Number.isFinite(time)) return time;
  throw new Error(`audio.${name} braucht zuerst die Zeit in Sekunden, etwa audio.${name}(1.2).`);
}

function shape(mixer: Mixer, start: number, length: number, gain: number, pan: number, send: number, sound: (time: number) => number): void {
  const from = toIndex(start);
  const count = toIndex(length);
  for (let index = 0; index < count; index++) {
    const value = sound(index / RATE) * gain * Math.min(1, index / 20) * Math.min(1, (count - index) / 120);
    addTo(mixer.effects, from + index, value, pan);
    addTo(mixer.room, from + index, value * send, pan * 0.6);
  }
}

function glide(from: number, to: number, speed: number): (time: number) => number {
  let phase = 0;
  return (time) => {
    phase += (2 * Math.PI * (to + (from - to) * Math.exp(-time * speed))) / RATE;
    return Math.sin(phase);
  };
}

export function createEffects(mixer: Mixer): Effects {
  const click = (time: number, gain: number, pan: number, pitch: number) => {
    const noise = createNoise(toIndex(time));
    const filter = createFilter(3200 * pitch, 1.2);
    shape(mixer, time, 0.05, gain * 0.5, pan, 0.06, (t) => {
      filter.run(noise());
      return filter.band * Math.exp(-t * 420) * 1.6 + Math.sin(2 * Math.PI * 1900 * pitch * t) * Math.exp(-t * 260) * 0.45;
    });
  };
  return {
    whoosh(time, options) {
      const { gain, pan, pitch, length } = withDefaults("audio.whoosh", { ...SHORT, length: 0.7 }, options);
      const noises = [createNoise(toIndex(checkTime("whoosh", time)) + 5), createNoise(toIndex(time) + 9)];
      const filters = [createFilter(), createFilter()];
      const from = toIndex(time);
      const count = toIndex(length);
      for (let index = 0; index < count; index++) {
        const progress = index / count;
        const bell = progress < 0.58 ? (progress / 0.58) ** 2.2 : ((1 - progress) / 0.42) ** 1.7;
        if (index % 32 === 0) filters.forEach((filter, side) => filter.tune((260 + 2700 * bell) * pitch * (side ? 1.06 : 1), 0.95));
        const sway = pan + (progress - 0.5) * 1.1;
        filters.forEach((filter, side) => {
          filter.run(noises[side]());
          const value = filter.band * bell * gain * 0.62;
          const place = Math.min(1, Math.max(-1, sway + (side ? 0.35 : -0.35)));
          addTo(mixer.effects, from + index, value, place);
          addTo(mixer.room, from + index, value * 0.22, place);
        });
      }
    },
    hit(time, options) {
      const { gain, pan, pitch, length } = withDefaults("audio.hit", { ...SHORT, length: 1.1 }, options);
      const noise = createNoise(toIndex(checkTime("hit", time)));
      const filter = createFilter(900, 0.8);
      const tone = glide(150 * pitch, 44 * pitch, 20);
      shape(mixer, time, length * 1.4, gain * 0.95, pan, 0.36, (t) => {
        filter.run(noise());
        return Math.tanh(tone(t) * Math.exp((-t * 4.4) / length) * 1.6) * 0.85 + filter.low * Math.exp(-t * 30) * 1.2 + filter.band * Math.exp((-t * 9) / length) * 0.16;
      });
    },
    sub(time, options) {
      const { gain, pan, pitch, length } = withDefaults("audio.sub", { ...SHORT, length: 1.6 }, options);
      const tone = glide(72 * pitch, 34 * pitch, 5);
      checkTime("sub", time);
      shape(mixer, time, length * 1.3, gain * 0.9, pan, 0.08, (t) => Math.tanh(tone(t) * Math.min(1, t / 0.012) * Math.exp((-t * 3) / length) * 1.5));
    },
    riser(time, options) {
      const { gain, pitch, length } = withDefaults("audio.riser", { ...SHORT, length: 2 }, options);
      playSwell(mixer.effects, mixer.room, { start: checkTime("riser", time), length, gain: gain * 0.5, from: 320 * pitch, to: 6400 * pitch, tone: 110 * pitch, shape: 2.2 });
    },
    shimmer(time, options) {
      const { gain, pan, pitch, length } = withDefaults("audio.shimmer", { ...SHORT, length: 1.6 }, options);
      checkTime("shimmer", time);
      const count = Math.max(5, Math.round(length * 9));
      for (let index = 0; index < count; index++) {
        const note = 84 + SHIMMER_NOTES[Math.floor(random(`glanz${index}`) * SHIMMER_NOTES.length)] + 12 * Math.log2(pitch);
        playKey(mixer.effects, mixer.room, { start: time + (index / count) * length * 0.75, note, gain: gain * 0.07 * (1 - (index / count) * 0.6), pan: Math.max(-1, Math.min(1, pan + between(`seite${index}`, -0.8, 0.8))), bright: 0.35, room: 0.9, kind: "bell" });
      }
    },
    click(time, options) {
      const { gain, pan, pitch } = withDefaults("audio.click", SHORT, options);
      click(checkTime("click", time), gain, pan, pitch);
    },
    pop(time, options) {
      const { gain, pan, pitch } = withDefaults("audio.pop", SHORT, options);
      const tone = glide(260 * pitch, 880 * pitch, 42);
      shape(mixer, checkTime("pop", time), 0.16, gain * 0.5, pan, 0.18, (t) => tone(t) * Math.exp(-t * 34));
    },
    tick(time, options) {
      const { gain, pan, pitch } = withDefaults("audio.tick", SHORT, options);
      checkTime("tick", time);
      shape(mixer, time, 0.12, gain * 0.42, pan, 0.16, (t) => (Math.sin(2 * Math.PI * 1150 * pitch * t) + 0.45 * Math.sin(2 * Math.PI * 2730 * pitch * t) * Math.exp(-t * 90)) * Math.exp(-t * 62));
    },
    typing(time, options) {
      const { gain, pan, pitch, length, speed } = withDefaults("audio.typing", { ...SHORT, length: 1.5, speed: 12 }, options);
      let at = checkTime("typing", time);
      for (let index = 0; at < time + length && index < 600; index++) {
        click(at, gain * between(`taste${index}`, 0.45, 0.85), pan + between(`ort${index}`, -0.2, 0.2), pitch * between(`ton${index}`, 0.55, 0.9));
        at += between(`pause${index}`, 0.6, 1.5) / Math.max(1, speed);
      }
    },
  };
}
