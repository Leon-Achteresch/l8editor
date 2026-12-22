import type { FrameLoader } from "./frame-loader";
import type { FramePresenter } from "./frame-presenter";
import type { MediaClock } from "./media-clock";
import type { PreviewClock, PreviewSettings } from "./preview";

export interface FramePlayerOptions {
  settings: PreviewSettings;
  frameRate: number;
  canvas: HTMLCanvasElement;
  ready: ReadonlySet<number>;
  loader: FrameLoader;
  presenter: FramePresenter;
  media: MediaClock;
  clock: PreviewClock;
  onStall: () => void;
  onEnd: () => void;
  onError: (error: unknown) => void;
}

export interface FramePlayer {
  readonly frame: number;
  readonly dropped: number;
  resume: () => void;
  upcoming: (count: number) => number[];
  stop: () => void;
}
