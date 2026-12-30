export type MoodName = "warm" | "elegant" | "driving" | "playful" | "epic" | "dark" | "calm";

export interface HitOptions {
  gain?: number;
  pan?: number;
  pitch?: number;
}

export interface LengthOptions extends HitOptions {
  length?: number;
}

export interface TypingOptions extends HitOptions {
  length?: number;
  speed?: number;
}

export interface MusicSection {
  from: number;
  to: number;
  intensity: number;
}

export interface MusicOptions {
  mood?: MoodName;
  bpm?: number;
  key?: string;
  from?: number;
  to?: number;
  intensity?: number;
  gain?: number;
  sections?: MusicSection[];
  hits?: number[];
}

export interface SoundScore {
  whoosh: (time: number, options?: LengthOptions) => void;
  hit: (time: number, options?: LengthOptions) => void;
  sub: (time: number, options?: LengthOptions) => void;
  riser: (time: number, options?: LengthOptions) => void;
  shimmer: (time: number, options?: LengthOptions) => void;
  click: (time: number, options?: HitOptions) => void;
  pop: (time: number, options?: HitOptions) => void;
  tick: (time: number, options?: HitOptions) => void;
  typing: (time: number, options?: TypingOptions) => void;
  music: (options?: MusicOptions) => void;
}
