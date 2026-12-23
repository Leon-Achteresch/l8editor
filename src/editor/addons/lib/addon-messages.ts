import { formatNumber } from "./addon-fields";
import type { AddonPlan } from "../types/addon-preview";

const SHOWN = { all: "", ends: " · Anfang und Schluss", lapse: " · Zeitraffer" } as const;

function seconds(value: number) {
  return formatNumber(Math.round(value * 10) / 10, "s");
}

export function previewSummary({ duration, shown }: AddonPlan) {
  return `${seconds(duration)}${SHOWN[shown]}`;
}

export function overrunLabel(over: number) {
  return `Video um ${seconds(over)} verlängern`;
}

export function placeSummary(plan: AddonPlan, inVideo: boolean) {
  if (!inVideo) return `Neues Video, ${plan.width} × ${plan.height}`;
  return plan.start > 0 ? `Im Video ab ${seconds(plan.start)}` : "Im Video ab dem Anfang";
}
