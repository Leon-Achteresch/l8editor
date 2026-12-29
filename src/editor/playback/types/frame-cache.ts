import type { LiveValue } from "./live-value";

export type FrameRange = [first: number, last: number];
export type FrameCache = LiveValue<readonly FrameRange[]>;

export interface CacheBarProps {
  cache: FrameCache;
  duration: number;
  frameRate: number;
}
