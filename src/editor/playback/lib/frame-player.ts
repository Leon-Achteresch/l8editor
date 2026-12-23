import { dueTick } from "./frame-tick";
import { playedRate, previewFrameAtTick, previewFrames } from "./preview-plan";
import type { FramePlayer, FramePlayerOptions } from "../types/frame-player";

const LOOKAHEAD = 16;
const CLOCK_INTERVAL_MS = 100;
const LATE_LIMIT_MS = 300;

export function playFrames({ settings, frameRate, canvas, ready, loader, presenter, media, clock, onStall, onEnd, onError }: FramePlayerOptions): FramePlayer {
  const period = 1000 * settings.plan.step / playedRate(settings.plan, frameRate);
  let tick = -1;
  let cursor = 0;
  let frame = settings.plan.first;
  let dropped = 0;
  let animation = 0;
  let clockAt = -Infinity;
  let lateSince: number | null = null;
  let early = false;
  let state: "playing" | "stalled" | "stopped" = "playing";

  const upcoming = (count: number) => {
    const frames: number[] = [];
    for (let next = cursor; next < cursor + count; next++) {
      const target = previewFrameAtTick(settings, next);
      if (target === null) break;
      frames.push(target);
    }
    return frames;
  };

  const stall = (now: number) => {
    state = "stalled";
    cancelAnimationFrame(animation);
    lateSince = null;
    media.pause(now);
    onStall();
  };

  const show = (due: number, target: number, pixels: Uint8Array<ArrayBuffer>) => {
    canvas.dataset.frame = String(target);
    presenter.show(target, pixels);
    dropped += Math.max(0, due - tick - 1);
    tick = due;
    frame = target;
    lateSince = null;
    const next = previewFrameAtTick(settings, tick + 1);
    const prepared = next === null ? undefined : loader.get(next);
    if (next !== null && prepared) presenter.prepare(next, prepared);
  };

  const step = (now: number) => {
    if (state !== "playing") return;
    animation = requestAnimationFrame(step);
    try {
      const elapsed = media.elapsed(now);
      const due = Math.max(tick, dueTick(elapsed, lateSince === null ? tick : -Infinity, period, early));
      const target = previewFrameAtTick(settings, due);
      cursor = due;
      if (target === null) { stop(); frame = previewFrames(settings).at(-1) ?? frame; clock.update(frame / frameRate); onEnd(); return; }
      if (due !== tick) {
        const pixels = loader.get(target);
        if (pixels) { show(due, target, pixels); early = due * period > elapsed; }
        else if (!ready.has(target)) { stall(now); return; }
        else if (now - (lateSince ??= now) > LATE_LIMIT_MS) { stall(now); return; }
      }
      loader.want(upcoming(LOOKAHEAD).filter((candidate) => ready.has(candidate)));
      if (now - clockAt >= CLOCK_INTERVAL_MS) { clock.update(frame / frameRate); clockAt = now; }
    } catch (error) { stop(); onError(error); }
  };

  const stop = () => {
    state = "stopped";
    cancelAnimationFrame(animation);
    media.stop();
  };

  animation = requestAnimationFrame((now) => { media.start(now); step(now); });
  return {
    get frame() { return frame; },
    get dropped() { return dropped; },
    upcoming,
    resume() {
      if (state !== "stalled") return;
      state = "playing";
      animation = requestAnimationFrame((now) => { media.resume(now); step(now); });
    },
    stop,
  };
}
