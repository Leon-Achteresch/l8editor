import type { AddonTarget } from "../types/addon-catalog";
import type { AddonPlan } from "../types/addon-preview";

const ENTERED_SECONDS = 1;

export function shownTime({ comp, layer }: AddonTarget, inVideo: boolean, plan: AddonPlan | null) {
  if (!plan) return undefined;
  const entered = Math.min(ENTERED_SECONDS, plan.duration / 2);
  const insideVideo = comp === undefined ? inVideo : layer !== undefined;
  if (!insideVideo) return entered;
  return inVideo ? plan.start + entered : undefined;
}
