import { previewFrameAt } from "./preview-plan";
import { createPreviewRaster } from "./preview-raster";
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
  const controller = new AbortController();
  let lastClock = -Infinity;
  let waitingSince: number | null = null;
  let pausedMs = 0;
  const raster = createPreviewRaster(buffer);
  const draw = (index: number) => {
    context.putImageData(raster(index), 0, 0);
    frame = index;
  };
  draw(frame);
  clock.update(frame / frameRate);
  const started = performance.now();
  const fail = (error: unknown) => {
    if (stopped) return;
    stopped = true;
    onError(error);
  };
  const tick = (now: number) => {
    if (stopped) return;
    try {
      if (buffer.error !== undefined) throw buffer.error;
      if (waitingSince !== null) pausedMs += Math.max(0, now - waitingSince);
      const next = previewFrameAt(settings, now - started - pausedMs);
      const last = settings.plan.first + Math.floor((settings.plan.end - settings.plan.first) / settings.plan.step) * settings.plan.step;
      const target = next ?? last;
      if (!buffer.frames.has(target) && buffer.waitForFrame) {
        waitingSince = now;
        void buffer.waitForFrame(target, controller.signal).then(() => {
          if (!stopped) animation = requestAnimationFrame(tick);
        }, fail);
        return;
      }
      buffer.preload?.(target);
      if (!buffer.frames.has(target) && (buffer.pending || buffer.preload)) {
        waitingSince = now;
        animation = requestAnimationFrame(tick);
        return;
      }
      waitingSince = null;
      if (next === null) {
        if (frame !== last) draw(last);
        clock.update(frame / frameRate);
        stopped = true;
        onEnd(frame);
        return;
      }
      if (next !== frame) draw(next);
      if (now - lastClock >= CLOCK_INTERVAL_MS) { clock.update(frame / frameRate); lastClock = now; }
      animation = requestAnimationFrame(tick);
    } catch (error) { fail(error); }
  };
  animation = requestAnimationFrame(tick);
  return () => {
    stopped = true;
    controller.abort();
    cancelAnimationFrame(animation);
    return frame;
  };
}
