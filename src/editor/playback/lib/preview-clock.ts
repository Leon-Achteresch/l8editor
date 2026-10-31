import type { PreviewClock } from "../types/preview";

export function createPreviewClock(): PreviewClock {
  let time: number | null = null;
  const listeners = new Set<() => void>();
  return {
    subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    getTime: () => time,
    update: (next) => {
      if (time === next) return;
      time = next;
      for (const listener of listeners) listener();
    },
  };
}
