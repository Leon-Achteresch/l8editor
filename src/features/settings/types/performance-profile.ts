import type { EngineSettingValues } from "./engine-settings";

export interface PerformanceProfile {
  value: "light" | "balanced" | "strong";
  label: string;
  values: EngineSettingValues;
}
