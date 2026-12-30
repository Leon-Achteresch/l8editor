import type { Chord } from "../types/synth";

export interface Mood {
  bpm: number;
  key: string;
  beatsPerChord: number;
  chords: Chord[];
  scale: number[];
}
