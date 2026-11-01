import { playPreview } from "../../src/editor/playback/lib/preview-player";
import { createPreviewClock } from "../../src/editor/playback/lib/preview-clock";
import { summarizePlayback } from "./playback-metrics.mjs";

// Only the disposable benchmark instruments these APIs; the product is untouched.
export function measurePlayback({ buffer, settings, seconds, timerQuantumMs }) {
  const canvas = document.createElement("canvas");
  document.body.append(canvas);
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Canvas context unavailable");
  const schedule = window.requestAnimationFrame.bind(window);
  const put = context.putImageData.bind(context);
  const preload = buffer.preload;
  const has = buffer.frames.has.bind(buffer.frames);
  const draws = [];
  const ticks = [];
  const started = performance.now();
  let wanted = settings.plan.first;
  let unavailable = 0;
  let stop;
  let timer;
  let finished = false;
  let hiddenDuringRun = document.visibilityState !== "visible";
  const visibility = () => { hiddenDuringRun ||= document.visibilityState !== "visible"; };
  document.addEventListener("visibilitychange", visibility);
  let resolve;
  let reject;
  const done = new Promise((accept, fail) => { resolve = accept; reject = fail; });
  const finish = (error) => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", visibility);
    stop?.();
    window.requestAnimationFrame = schedule;
    buffer.preload = preload;
    buffer.frames.has = has;
    context.putImageData = put;
    const elapsedMs = performance.now() - started;
    canvas.remove();
    if (error) { reject(error); return; }
    resolve({ ...summarizePlayback({ fps: settings.plan.fps, frameCount: settings.plan.end - settings.plan.start + 1,
      elapsedMs, draws, ticks, unavailable, timerQuantumMs }), visible: !hiddenDuringRun, focused: document.hasFocus() });
  };
  buffer.preload = (frame) => { wanted = frame; preload?.(frame); };
  buffer.frames.has = (frame) => { const present = has(frame); if (frame === wanted && !present) unavailable++; return present; };
  context.putImageData = (...args) => {
    const before = performance.now();
    put(...args);
    draws.push({ frame: wanted, atMs: performance.now() - started, workMs: performance.now() - before });
  };
  window.requestAnimationFrame = (callback) => schedule((now) => {
    if (finished) return;
    const before = performance.now();
    const count = draws.length;
    callback(now);
    ticks.push({ atMs: now - started, workMs: performance.now() - before, drew: draws.length > count });
  });
  try {
    stop = playPreview({ settings, buffer, canvas, frameRate: settings.plan.fps, clock: createPreviewClock(),
      onEnd: () => finish(new Error("Looping player ended unexpectedly")), onError: finish });
    timer = setTimeout(() => finish(), seconds * 1000);
  } catch (error) { finish(error); }
  return done;
}
