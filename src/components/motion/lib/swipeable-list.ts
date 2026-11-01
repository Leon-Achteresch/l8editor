import type { SwipeActionTone } from "../types/swipeable-list";

// Distance-based release spring keeps short rebounds and full reveals feeling
// equally direct, closer to native mobile list interactions.
export const ROW_SETTLE = {
  type: "spring",
  stiffness: 560,
  damping: 48,
  mass: 0.82,
  restDelta: 0.5,
  restSpeed: 8,
} as const;

export const OPEN_DISTANCE_RATIO = 0.46;

export const CLOSE_DISTANCE_RATIO = 0.72;

export const OPEN_VELOCITY = 720;

export const CLOSE_VELOCITY = 320;

export const FLING_DISTANCE = 14;

export const RELEASE_VELOCITY_LIMIT = 1500;

export const ACTION_TONE_CLASS: Record<SwipeActionTone, string> = {
  neutral: "text-muted-foreground group-hover:text-foreground",
  primary: "text-foreground",
  success: "text-emerald-600 dark:text-emerald-400",
  warning: "text-amber-600 dark:text-amber-400",
  danger: "text-destructive",
};

export function isActionableSide(value: number, sideWidth: number) {
  return sideWidth > 0 && Math.abs(value) > 0;
}

export function clampReleaseVelocity(velocity: number) {
  return Math.max(-RELEASE_VELOCITY_LIMIT, Math.min(RELEASE_VELOCITY_LIMIT, velocity));
}
