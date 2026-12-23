import type { Snapshot } from "../../types/editor";

export type EditorComp = NonNullable<Snapshot["comp"]>;
export type EditorClip = EditorComp["layers"][number];

export interface SoundClipFieldProps {
  label: string;
  clips: EditorClip[];
  value: number;
  disabled: boolean;
  onChange: (id: number) => void;
}

export interface LoudnessReading {
  integrated: number | null;
  peak: number;
}

export interface LoudnessPlan {
  gain: number;
  after: number;
  limited: boolean;
}

export interface Pauses {
  pauses: { start: number; end: number }[];
  seconds: number;
}

export interface Beats {
  bpm: number;
  beats: number[];
}
