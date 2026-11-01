import type { PropertyContext, PropertyGroup } from "../../types/properties";

export type MotionPreset = "fade" | "rise";

export interface MotionPresetsProps {
  tree: PropertyGroup;
  context: PropertyContext;
}
