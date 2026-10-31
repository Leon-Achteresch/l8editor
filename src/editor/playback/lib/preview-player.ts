import { previewFrameAt } from "./preview-plan";
import type { PreviewPlayerOptions } from "../types/preview";

const CLOCK_INTERVAL_MS = 100;

export function playPreview({ settings, buffer, canvas, frameRate, clock, onEnd, onError }: PreviewPlayerOptions) {
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Die Videovorschau konnte nicht gestartet werden.");
  canvas.width = buffer.width;
  canvas.height = buffer.height;
  let frame = settings.plan.first;
  let animation = 0;
  let stopped = false;
  let lastClock = -Infinity;
  const draw = (index: number) => {
    const bitmap = buffer.frames.get(index);
    if (!bitmap) throw new Error(`Vorschaubild ${index} fehlt.`);
    context.drawImage(bitmap, 0, 0);
    frame = index;
  };
  draw(frame);
  clock.update(frame / frameRate);
  const started = performance.now();
  const tick = (now: number) => {
    if (stopped) return;
    try {
      const next = previewFrameAt(settings, now - started);
      if (next === null) { stopped = true; onEnd(frame); return; }
      if (next !== frame) draw(next);
      if (now - lastClock >= CLOCK_INTERVAL_MS) { clock.update(frame / frameRate); lastClock = now; }
      animation = requestAnimationFrame(tick);
    } catch (error) { stopped = true; onError(error); }
  };
  animation = requestAnimationFrame(tick);
  return () => {
    stopped = true;
    cancelAnimationFrame(animation);
    return frame;
  };
}
