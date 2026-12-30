import { strictNames } from "../../scene/lib/names";
import type { MusicOptions, SoundScore } from "../types/sound";
import { createMixer, toIndex } from "./dsp";
import { createEffects } from "./effects";
import { playMusic } from "./ensembles";
import { mixDown } from "./master";
import { planMusic, readyMusic } from "./music-plan";

const DRY_ROOM = 1.4;
const EPIC_ROOM = 3.4;
const WIDE_MOODS = new Set(["epic", "dark", "elegant", "calm"]);

export function renderSound(composers: ((audio: SoundScore) => void)[], duration: number): Float32Array<ArrayBuffer> | null {
  if (composers.length === 0) return null;
  const mixer = createMixer(Math.max(1, toIndex(duration)));
  let room = DRY_ROOM;
  const score: SoundScore = strictNames({
    ...createEffects(mixer),
    music(options?: MusicOptions) {
      const ready = readyMusic(options, duration);
      if (WIDE_MOODS.has(ready.mood)) room = EPIC_ROOM;
      const own = ready.gain === 1 ? mixer : { ...createMixer(mixer.length), effects: mixer.effects };
      playMusic(own, ready.mood, planMusic(ready));
      if (own !== mixer) blend(own, mixer, ready.gain);
    },
  }, "audio");
  composers.forEach((compose) => compose(score));
  return mixDown(mixer, room);
}

function blend(from: ReturnType<typeof createMixer>, to: ReturnType<typeof createMixer>, gain: number): void {
  for (const bus of ["music", "drums", "room"] as const) {
    for (const side of ["left", "right"] as const) {
      const target = to[bus][side];
      from[bus][side].forEach((value, index) => { target[index] += value * gain; });
    }
  }
  from.duck.forEach((value, index) => { to.duck[index] = Math.min(to.duck[index], 1 - (1 - value) * gain); });
}
