import type { PropertyContext, PropertyGroup } from "../../inspector/types/properties";

export type MotionPreset = "fade" | "rise" | "slide" | "pop";

export interface MotionPresetOptions {
  duration: number;
  direction: "in" | "out";
}

export interface MotionPresetDefinition {
  id: MotionPreset;
  name: string;
}

export interface MotionPreviewProps {
  preset: MotionPreset;
  options: MotionPresetOptions;
  playing: boolean;
}

export interface MotionPresetCardProps {
  preset: MotionPreset;
  options: MotionPresetOptions;
  name: string;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
  onApply: () => void;
}

export interface MotionPresetsProps {
  tree: PropertyGroup;
  context: PropertyContext;
}
