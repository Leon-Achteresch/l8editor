export interface MediaClock {
  start: (now: number) => void;
  elapsed: (now: number) => number;
  pause: (now: number) => void;
  resume: (now: number) => void;
  stop: () => void;
}
