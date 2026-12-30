export interface Bus {
  left: Float32Array<ArrayBuffer>;
  right: Float32Array<ArrayBuffer>;
}

export interface Mixer {
  length: number;
  music: Bus;
  drums: Bus;
  effects: Bus;
  room: Bus;
  duck: Float32Array<ArrayBuffer>;
}

export interface Tone {
  start: number;
  length: number;
  frequency: number;
  gain: number;
  pan?: number;
  attack?: number;
  release?: number;
  decay?: number;
  sustain?: number;
  voices?: number;
  spread?: number;
  wave?: "saw" | "square" | "triangle" | "sine";
  cutoff?: number;
  sweep?: number;
  sweepTime?: number;
  resonance?: number;
  drive?: number;
  vibrato?: number;
  room?: number;
}

export interface Chord {
  root: number;
  notes: number[];
}

export interface Beat {
  time: number;
  length: number;
  bar: number;
  step: number;
  intensity: number;
  chord: Chord;
  voicing: number[];
  chordStart: boolean;
  chordLength: number;
}

export interface MusicPlan {
  beats: Beat[];
  end: number;
  final: { time: number; length: number; chord: Chord; voicing: number[] };
  hits: number[];
  intensity: (time: number) => number;
  gain: number;
}
