import type { FrameTask } from "../types/frame-task";

export function createFrameTask(): FrameTask {
  let pending: (() => void) | null = null;
  let handle = 0;
  return {
    request(task) {
      const scheduled = pending !== null;
      pending = task;
      if (scheduled) return;
      handle = requestAnimationFrame(() => {
        const latest = pending;
        pending = null;
        latest?.();
      });
    },
    cancel() {
      if (pending) cancelAnimationFrame(handle);
      pending = null;
    },
  };
}
