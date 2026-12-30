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

export interface DrumOptions {
  gain: number;
  pan?: number;
  room?: number;
}
