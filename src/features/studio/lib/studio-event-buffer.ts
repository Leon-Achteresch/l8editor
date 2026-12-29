import type { TurnEvent } from "@/features/ai-chat/types/ai-chat";

const FLUSH_MS = 40;

export function createEventBuffer(apply: (events: TurnEvent[]) => void) {
  let events: TurnEvent[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;

  function flush() {
    timer = null;
    const ready = events;
    events = [];
    if (ready.length) apply(ready);
  }

  return {
    push: (event: TurnEvent) => {
      events.push(event);
      timer ??= setTimeout(flush, FLUSH_MS);
    },
    close: () => {
      if (timer) clearTimeout(timer);
      flush();
    },
  };
}
