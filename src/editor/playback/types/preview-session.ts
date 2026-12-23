import type { PreviewSettings } from "./preview";
import type { RenderRate } from "./playthrough";

export interface PreviewTarget {
  comp: number;
  frameRate: number;
  width: number;
  height: number;
}

export interface PreviewSessionOptions extends PreviewTarget {
  settings: PreviewSettings;
  signal: AbortSignal;
  onProgress: () => void;
  onFailed: (error: unknown) => void;
}

export interface PreviewSession {
  width: number;
  height: number;
  workers: number;
  ready: ReadonlySet<number>;
  rate: RenderRate;
  readonly finished: boolean;
  readonly truncated: boolean;
  readFrame: (frame: number, offset: number | null) => Promise<ArrayBuffer | null>;
  readAudio: (start: number, frames: number, rate: number) => Promise<ArrayBuffer>;
}
