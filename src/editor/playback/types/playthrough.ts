export interface PlaythroughState {
  order: readonly number[];
  ready: ReadonlySet<number>;
  framesPerSecond: number;
  playedPerSecond: number;
}

export interface RenderRate {
  add: (frames: number, now: number) => void;
  perSecond: (now: number) => number;
}
