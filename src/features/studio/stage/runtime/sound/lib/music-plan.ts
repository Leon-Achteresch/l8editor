import type { ReadyMusic } from "../types/music-plan";
import { clamp } from "../../motion/lib/interpolate";
import { pick, withDefaults } from "../../scene/lib/names";
import type { MusicOptions, MusicSection } from "../types/sound";
import type { Beat, Chord, MusicPlan } from "../types/synth";
import { keyRoot, leadVoices } from "./harmony";
import { MOODS } from "./moods";

const GLIDE = 0.6;
const SHORTEST = 1;
const MOST_FINAL = 4;
const FINAL_SHARE = 0.28;
const SECTION_LIFT = 1.08;

function smoothSections(sections: MusicSection[], time: number): number {
  const at = (moment: number) => {
    const found = sections.find(({ from, to }) => moment >= from && moment < to);
    if (found) return found.intensity;
    const before = sections.filter(({ to }) => to <= moment).at(-1);
    return (before ?? sections[0]).intensity;
  };
  return at(time) * 0.75 + at(time - GLIDE / 2) * 0.25;
}

function arc(time: number, from: number, to: number): number {
  const progress = clamp((time - from) / Math.max(0.001, to - from));
  return 0.42 + 0.58 * clamp(progress / 0.45);
}

export function readyMusic(options: MusicOptions | undefined, duration: number): ReadyMusic {
  const name = options?.mood ?? "warm";
  const mood = pick("Die Stimmung", MOODS, name);
  const ready = withDefaults<ReadyMusic>("audio.music", { mood: name, bpm: mood.bpm, key: mood.key, from: 0, to: duration, intensity: 0.7, gain: 1, sections: [], hits: [] }, options);
  if (!(ready.bpm >= 40 && ready.bpm <= 200)) throw new Error("audio.music: bpm geht von 40 bis 200.");
  if (!(ready.to - ready.from >= SHORTEST)) throw new Error(`audio.music braucht mindestens ${SHORTEST} Sekunde zwischen from und to.`);
  if (ready.sections.some(({ from, to, intensity }) => !(to > from) || !(intensity >= 0 && intensity <= 1))) throw new Error("audio.music: Jeder Abschnitt braucht from, to und intensity von 0 bis 1.");
  if (ready.hits.some((hit) => !Number.isFinite(hit))) throw new Error("audio.music: hits braucht Zeiten in Sekunden, etwa hits: [4, 8.5].");
  return { ...ready, sections: [...ready.sections].sort((a, b) => a.from - b.from), hits: ready.hits.filter((hit) => hit > ready.from + 0.2 && hit < ready.to - 0.1).sort((a, b) => a - b) };
}

export function planMusic(options: ReadyMusic): MusicPlan {
  const mood = MOODS[options.mood];
  const root = keyRoot(options.key);
  const { from, to, hits, sections } = options;
  const beatLength = 60 / options.bpm;
  const lastHit = hits.at(-1);
  const roomForFinal = Math.min(MOST_FINAL, Math.max(beatLength * 2, (to - from) * FINAL_SHARE));
  const finalTime = lastHit !== undefined && to - lastHit <= MOST_FINAL * 1.6 ? lastHit : to - roomForFinal;
  const intensity = (time: number) => clamp(options.intensity * (sections.length > 0 ? smoothSections(sections, time) * SECTION_LIFT : arc(time, from, finalTime)));
  const edges = [from, ...hits.filter((hit) => hit < finalTime - beatLength), finalTime];
  const shifted = (chord: Chord): Chord => ({ root: (chord.root + root) % 12, notes: chord.notes });
  const beats: Beat[] = [];
  let voicing: number[] | null = null;
  let turn = 0;
  for (let part = 0; part < edges.length - 1; part++) {
    const [start, end] = [edges[part], edges[part + 1]];
    const count = Math.max(1, Math.round((end - start) / beatLength));
    const length = (end - start) / count;
    for (let step = 0; step < count; step++) {
      const chordStart = step % mood.beatsPerChord === 0;
      const chord = shifted(mood.chords[turn % mood.chords.length]);
      if (chordStart) voicing = leadVoices(chord, voicing);
      const time = start + step * length;
      const left = Math.min(mood.beatsPerChord - (step % mood.beatsPerChord), count - step);
      beats.push({ time, length, bar: Math.floor(step / 4), step: step % 4, intensity: intensity(time), chord, voicing: voicing ?? [], chordStart, chordLength: left * length });
      if (step % mood.beatsPerChord === mood.beatsPerChord - 1 || step === count - 1) turn += 1;
    }
  }
  const home = shifted(mood.chords[0]);
  return { beats, end: to, final: { time: finalTime, length: to - finalTime, chord: home, voicing: leadVoices(home, voicing) }, hits: hits.filter((hit) => hit < finalTime - beatLength), intensity, gain: options.gain };
}
