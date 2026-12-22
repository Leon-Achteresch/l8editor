import type { PreviewSettings } from "../types/preview";
import { previewFrameAtTick } from "./preview-plan";

export function playableSettings(settings: PreviewSettings, ready: ReadonlySet<number>): PreviewSettings {
  const { plan } = settings;
  let end = plan.first;
  const once = { ...settings, loop: false };
  for (let tick = 0; ; tick++) {
    const frame = previewFrameAtTick(once, tick);
    if (frame === null || !ready.has(frame)) break;
    end = frame;
  }
  return { ...settings, plan: { ...plan, start: plan.first, end } };
}
