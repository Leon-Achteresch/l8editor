import { timelineTimecode } from "../../lib/timeline-timecode";

const MIN_LABEL_WIDTH = 76;

export function timelineTicks(duration: number, frameRate: number, width: number) {
  const fps = Math.max(1, Math.round(frameRate));
  const frames = Math.max(1, Math.round(duration * frameRate));
  const candidates = [...new Set([1, 2, 5, 10, Math.round(fps / 2), fps, 2 * fps, 5 * fps, 10 * fps, 30 * fps, 60 * fps])].sort((a, b) => a - b);
  const minimumStep = frames * MIN_LABEL_WIDTH / Math.max(width, MIN_LABEL_WIDTH);
  const step = candidates.find((value) => value >= minimumStep) ?? Math.ceil(minimumStep / fps) * fps;
  return Array.from({ length: Math.floor(frames / step) + 1 }, (_, index) => {
    const frame = index * step;
    const time = frame / frameRate;
    const code = timelineTimecode(time, frameRate).split(":");
    return { frame, position: time / duration * 100, label: `${code[2]}:${code[3]}f` };
  });
}

export function snapTimelineTime(time: number, duration: number, frameRate: number) {
  return Math.max(0, Math.min(duration - 1 / frameRate, Math.round(time * frameRate) / frameRate));
}
