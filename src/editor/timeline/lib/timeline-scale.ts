import { timelineTimecode } from "../../lib/timeline-timecode";

const MIN_LABEL_WIDTH = 76;

function frameBoundary(value: number) {
  const nearest = Math.round(value);
  const tolerance = Number.EPSILON * Math.max(1, Math.abs(value)) * 4;
  return Math.abs(value - nearest) <= tolerance ? nearest : value;
}

export function timelineTicks(duration: number, frameRate: number, width: number) {
  if (![duration, frameRate, width].every(Number.isFinite) || duration <= 0 || frameRate <= 0 || width < 0 || duration * frameRate > Number.MAX_SAFE_INTEGER) return [];
  const fps = Math.max(1, Math.ceil(frameRate));
  const frames = Math.max(0, Math.floor(frameBoundary(duration * frameRate)));
  const candidates = [...new Set([1, 2, 5, 10, Math.round(fps / 2), fps, 2 * fps, 5 * fps, 10 * fps, 30 * fps, 60 * fps])].sort((a, b) => a - b);
  const minimumStep = frames * MIN_LABEL_WIDTH / Math.max(width, MIN_LABEL_WIDTH);
  const step = candidates.find((value) => value >= minimumStep) ?? Math.ceil(minimumStep / fps) * fps;
  return Array.from({ length: Math.floor(frames / step) + 1 }, (_, index) => {
    const frame = index * step;
    const time = frame / frameRate;
    const code = timelineTimecode(time, frameRate).split(":");
    return { frame, position: time / duration * 100, label: `${code.slice(duration >= 3600 ? 0 : duration >= 60 ? 1 : 2).join(":")}f` };
  });
}

export function snapTimelineTime(time: number, duration: number, frameRate: number) {
  if (![time, duration, frameRate].every(Number.isFinite) || duration <= 0 || frameRate <= 0 || duration * frameRate > Number.MAX_SAFE_INTEGER) return 0;
  const lastFrame = Math.max(0, Math.ceil(frameBoundary(duration * frameRate)) - 1);
  const clamped = Math.max(0, Math.min(duration, time));
  return Math.min(lastFrame, Math.round(clamped * frameRate)) / frameRate;
}
