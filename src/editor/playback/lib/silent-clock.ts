import type { MediaClock } from "../types/media-clock";

export function createSilentClock(): MediaClock {
  let origin = 0;
  let paused: number | null = null;
  return {
    start(now) { origin = now; paused = null; },
    elapsed: (now) => Math.max(0, (paused ?? now) - origin),
    pause(now) { paused ??= now; },
    resume(now) {
      if (paused === null) return;
      origin += now - paused;
      paused = null;
    },
    stop() { paused ??= origin; },
  };
}
