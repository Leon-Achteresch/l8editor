import type { CSSProperties } from "react";
import type { z } from "zod";
import type { motionPresetSchema, motionStateSchema } from "../lib/motion-presets";

export type MotionPreset = z.infer<typeof motionPresetSchema>;
export type MotionState = z.infer<typeof motionStateSchema>;
export type MotionEase = NonNullable<MotionPreset["ease"]>;
export type MotionDirection = MotionPreset["directions"][number];
export type MotionUnit = NonNullable<MotionPreset["unit"]>;
export type MotionOrder = "forward" | "backward" | "random";
export type MotionPlace = "start" | "playhead" | "end";

export interface MotionOptions {
  duration: number | null;
  direction: MotionDirection | null;
  strength: number;
  ease: MotionEase | null;
  unit: MotionUnit | null;
  order: MotionOrder;
  stagger: number | null;
  place: MotionPlace | null;
  layerOffset: number;
}

export interface MotionOptionsPanelProps {
  preset: MotionPreset;
  options: MotionOptions;
  layerCount: number;
  onChange: (change: Partial<MotionOptions>) => void;
}

export interface OptionSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}

export interface OptionSelectProps<T extends string> {
  label: string;
  value: T;
  labels: Record<T, string>;
  choices: readonly T[];
  onChange: (value: T) => void;
}

export interface DirectionPickerProps {
  directions: MotionDirection[];
  value: MotionDirection | null;
  entering: boolean;
  onChange: (direction: MotionDirection) => void;
}

export interface PresetPreviewProps {
  preset: MotionPreset;
}

export type PresetPreviewStyle = CSSProperties & { "--poster": number };
