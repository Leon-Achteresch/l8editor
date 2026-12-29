export interface PlaythroughState {
  order: readonly number[];
  ready: ReadonlySet<number>;
  framesPerSecond: number;
  playedPerSecond: number;
  workers: number;
}

export interface RenderRate {
  begin: (workers: number, now: number) => void;
  add: (frames: number, now: number) => void;
  perSecond: (now: number) => number;
}
