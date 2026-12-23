import type { TimelineLayer } from "../../timeline/types/row";
import type { TransitionTarget } from "../types/transition-library";

export const CLIP_SELECTOR = "[data-transition-clip]";

export function transitionEdges({ transitions }: Pick<TimelineLayer, "transitions">) {
  return (["start", "end"] as const).filter((edge) => transitions?.[edge]?.kind).join(" ");
}

export function transitionTargetAt(elements: Element[], x: number, seconds: number): TransitionTarget | null {
  const clip = elements.map((element) => element.closest<HTMLElement>(CLIP_SELECTOR)).find((element) => element !== null);
  if (!clip || clip.dataset.transitionLocked === "true") return null;
  const layer = Number(clip.dataset.transitionClip);
  const length = Number(clip.dataset.transitionLength);
  if (!Number.isSafeInteger(layer) || layer <= 0 || !(length > 0)) return null;
  const rect = clip.getBoundingClientRect();
  const edge = x < rect.left + rect.width / 2 ? "start" : "end";
  const width = Math.min(rect.width, Math.max(2, seconds / length * rect.width));
  const replaces = Boolean(clip.dataset.transitionEdges?.split(" ").includes(edge));
  return { layer, edge, replaces, width, top: rect.top, height: rect.height, left: edge === "start" ? rect.left : rect.right - width };
}
