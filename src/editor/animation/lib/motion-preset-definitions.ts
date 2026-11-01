import type { MotionPresetDefinition, MotionPresetOptions } from "../types/motion-preset";

export const QUICK_MOTION_PRESETS: MotionPresetDefinition[] = [
  { id: "fade", name: "Sanft" },
  { id: "rise", name: "Von unten" },
  { id: "slide", name: "Von links" },
  { id: "pop", name: "Zoom" },
];

export const DEFAULT_MOTION_OPTIONS: MotionPresetOptions = { duration: 0.6, direction: "in" };
export const MOTION_DURATIONS = [0.3, 0.6, 1];
export const MOTION_DISTANCE = 48;
export const MOTION_START_SCALE = 0.8;
