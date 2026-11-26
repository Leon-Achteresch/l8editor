import { snapTimelineTime } from "./timeline-scale";

export function scrubTime(clientX: number, left: number, width: number, duration: number, frameRate: number) {
  if (width <= 0) return 0;
  return snapTimelineTime((clientX - left) / width * duration, duration, frameRate);
}
