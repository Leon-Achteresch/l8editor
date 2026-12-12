import type { PropertyContext, PropertyGroup } from "../../inspector/types/properties";

export interface WarpProgress {
  step: number;
  done: number;
  total: number;
  cancelled: boolean;
  error?: string | null;
}

export interface WarpStatus {
  running: boolean;
  progress: WarpProgress | null;
  outcome: WarpProgress | null;
  analyzed: boolean;
  frames: number | null;
}

export interface WarpAnalysisProps {
  effect: Pick<PropertyGroup, "uid">;
  context: PropertyContext;
}
