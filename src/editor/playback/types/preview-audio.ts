import type { MediaClock } from "./media-clock";
import type { PreviewSettings } from "./preview";

export interface AudioClockOptions {
  context: AudioContext;
  settings: PreviewSettings;
  frameRate: number;
  read: (start: number, frames: number, rate: number) => Promise<ArrayBuffer>;
  onError: (error: unknown) => void;
}

export interface AudioClock extends MediaClock {
  preload: () => Promise<boolean>;
}

export interface AudioChunk {
  position: number;
  media: number;
  seconds: number;
}
