import type { MoodName } from "../types/sound";
import type { Chord } from "../types/synth";

export interface Mood {
  bpm: number;
  key: string;
  beatsPerChord: number;
  chords: Chord[];
  scale: number[];
}

const chord = (root: number, ...notes: number[]): Chord => ({ root, notes });

export const MOODS: Record<MoodName, Mood> = {
  warm: { bpm: 92, key: "F", beatsPerChord: 4, scale: [0, 2, 4, 7, 9], chords: [chord(0, 0, 4, 7, 11), chord(9, 0, 3, 7, 10), chord(5, 0, 4, 7, 11), chord(7, 0, 5, 7, 14)] },
  elegant: { bpm: 74, key: "D", beatsPerChord: 4, scale: [0, 2, 3, 7, 10], chords: [chord(0, 0, 3, 7, 14), chord(8, 0, 4, 7, 11), chord(3, 0, 4, 7, 14), chord(10, 0, 4, 7, 9)] },
  driving: { bpm: 120, key: "A", beatsPerChord: 4, scale: [0, 3, 5, 7, 10], chords: [chord(0, 0, 3, 7, 10), chord(8, 0, 4, 7, 14), chord(3, 0, 4, 7, 11), chord(10, 0, 4, 7, 14)] },
  playful: { bpm: 112, key: "C", beatsPerChord: 4, scale: [0, 2, 4, 7, 9], chords: [chord(0, 0, 4, 7, 9), chord(5, 0, 4, 7, 14), chord(2, 0, 3, 7, 10), chord(7, 0, 4, 7, 10)] },
  epic: { bpm: 88, key: "D", beatsPerChord: 4, scale: [0, 2, 3, 7, 8], chords: [chord(0, 0, 3, 7), chord(8, 0, 4, 7), chord(3, 0, 4, 7), chord(10, 0, 4, 7)] },
  dark: { bpm: 80, key: "C", beatsPerChord: 8, scale: [0, 2, 3, 7, 8], chords: [chord(0, 0, 3, 7), chord(1, 0, 4, 7), chord(8, 0, 4, 7), chord(7, 0, 4, 7)] },
  calm: { bpm: 68, key: "G", beatsPerChord: 8, scale: [0, 2, 4, 7, 9], chords: [chord(0, 0, 4, 7, 14), chord(5, 0, 4, 7, 11), chord(9, 0, 3, 7, 10), chord(5, 0, 4, 9, 14)] },
};
