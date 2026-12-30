import type { StudioEvent } from "../types/studio-run";

const FLUSH_MS = 40;

export function createEventBuffer(apply: (events: StudioEvent[]) => void) {
  let events: StudioEvent[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;

  function flush() {
    timer = null;
    const ready = events;
    events = [];
    if (ready.length) apply(ready);
  }

  return {
    push: (event: StudioEvent) => {
      events.push(event);
      timer ??= setTimeout(flush, FLUSH_MS);
    },
    close: () => {
      if (timer) clearTimeout(timer);
      flush();
    },
  };
}
