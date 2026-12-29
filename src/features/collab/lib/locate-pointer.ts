import type { Snapshot } from "@/editor/types/editor";
import type { Pointer } from "../types/collab";

export const VIEWER_AREA = ".canvas-stage";
export const TIMELINE_AREA = ".layer-timeline-content";
export const TIMELINE_SCALE = ".layer-playhead-area";
export const TIMELINE_LAYER = "[data-clip]";

export function locatePointer(target: EventTarget | null, clientX: number, clientY: number, comp: Snapshot["comp"]): Pointer | null {
  if (!comp || !(target instanceof Element)) return null;
  const viewport = target.closest(".canvas-viewport");
  const stage = viewport?.querySelector(VIEWER_AREA)?.getBoundingClientRect();
  if (stage?.width && stage.height) {
    return { area: "viewer", x: (clientX - stage.left) / stage.width * comp.width, y: (clientY - stage.top) / stage.height * comp.height };
  }
  const scale = target.closest(TIMELINE_AREA)?.querySelector(TIMELINE_SCALE)?.getBoundingClientRect();
  if (!scale?.width) return null;
  const layer = Number(target.closest(TIMELINE_LAYER)?.getAttribute("data-clip"));
  const time = (clientX - scale.left) / scale.width * comp.duration;
  return { area: "timeline", time: Math.max(0, Math.min(comp.duration, time)), layer: Number.isSafeInteger(layer) && layer > 0 ? layer : null };
}
