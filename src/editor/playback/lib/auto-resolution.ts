import type { PreviewSettings } from "../types/preview";
import { previewSize } from "./preview-plan";

const COARSEST_FIRST = ["quarter", "third", "half"] as const;

export function resolveAutoResolution(settings: PreviewSettings, comp: { width: number; height: number }, shownWidth: number): PreviewSettings {
  if (settings.resolution !== "auto") return settings;
  const enough = shownWidth > 0
    ? COARSEST_FIRST.find((resolution) => previewSize(comp.width, comp.height, { ...settings, resolution }).width >= shownWidth) : undefined;
  return { ...settings, resolution: enough ?? "full" };
}
