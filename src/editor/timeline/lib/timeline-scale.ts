import { timelineTimecode } from "./timeline-timecode";

const MIN_LABEL_WIDTH = 84;
const MIN_FRAME_TICK_WIDTH = 5;

function frameBoundary(value: number) {
  const nearest = Math.round(value);
  const tolerance = Number.EPSILON * Math.max(1, Math.abs(value)) * 4;
  return Math.abs(value - nearest) <= tolerance ? nearest : value;
}

function frameSteps(frameRate: number) {
  const fps = Math.max(1, Math.ceil(frameRate));
  return [...new Set([1, 2, 5, 10, Math.round(fps / 2), fps, 2 * fps, 5 * fps, 10 * fps, 30 * fps, 60 * fps])].filter((step) => step > 0).sort((a, b) => a - b);
}

function validScale(duration: number, frameRate: number, width: number) {
  return [duration, frameRate, width].every(Number.isFinite) && duration > 0 && frameRate > 0 && width >= 0 && duration * frameRate <= Number.MAX_SAFE_INTEGER;
}

function stepForWidth(duration: number, frameRate: number, width: number, minimumWidth: number) {
  const fps = Math.max(1, Math.ceil(frameRate));
  const frames = Math.max(0, Math.floor(frameBoundary(duration * frameRate)));
  const minimumStep = frames * minimumWidth / Math.max(width, minimumWidth);
  return frameSteps(frameRate).find((value) => value >= minimumStep) ?? Math.ceil(minimumStep / fps) * fps;
}

export function timelinePercent(time: number, duration: number) {
  return Number.isFinite(time) && duration > 0 ? time / duration * 100 : 0;
}

export function timelineTicks(duration: number, frameRate: number, width: number) {
  if (!validScale(duration, frameRate, width)) return [];
  const frames = Math.max(0, Math.floor(frameBoundary(duration * frameRate)));
  const step = stepForWidth(duration, frameRate, width, MIN_LABEL_WIDTH);
  return Array.from({ length: Math.floor(frames / step) + 1 }, (_, index) => {
    const frame = index * step;
    const time = frame / frameRate;
    const code = timelineTimecode(time, frameRate).split(":");
    return { frame, position: timelinePercent(time, duration), label: `${code.slice(duration >= 3600 ? 0 : duration >= 60 ? 1 : 2).join(":")}f` };
  });
}

export function timelineFrameTickSpacing(duration: number, frameRate: number, width: number) {
  if (!validScale(duration, frameRate, width)) return 100;
  const label = stepForWidth(duration, frameRate, width, MIN_LABEL_WIDTH);
  const minimum = stepForWidth(duration, frameRate, width, MIN_FRAME_TICK_WIDTH);
  const step = frameSteps(frameRate).find((value) => value >= minimum && label % value === 0) ?? label;
  return Math.min(100, timelinePercent(step / frameRate, duration));
}

export function snapTimelineTime(time: number, duration: number, frameRate: number) {
  if (![time, duration, frameRate].every(Number.isFinite) || duration <= 0 || frameRate <= 0 || duration * frameRate > Number.MAX_SAFE_INTEGER) return 0;
  const lastFrame = Math.max(0, Math.ceil(frameBoundary(duration * frameRate)) - 1);
  const clamped = Math.max(0, Math.min(duration, time));
  return Math.min(lastFrame, Math.round(clamped * frameRate)) / frameRate;
}
