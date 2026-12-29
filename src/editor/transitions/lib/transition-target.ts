import { MAX_TRANSITION_SECONDS } from "./edge-time";
import type { TimelineLayer } from "../../timeline/types/row";
import type { TransitionTarget } from "../types/transition-library";
import type { EdgeSide } from "../types/transitions";

export const CLIP_SELECTOR = "[data-transition-clip]";

export function transitionLengths({ transitions }: Pick<TimelineLayer, "transitions">) {
  const length = (side: EdgeSide) => {
    const edge = transitions?.[side];
    if (!edge?.kind) return undefined;
    return Math.min(MAX_TRANSITION_SECONDS, edge.window ? edge.window[1] - edge.window[0] : edge.duration);
  };
  return { "data-transition-start": length("start"), "data-transition-end": length("end") };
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
  const replaced = Number(edge === "start" ? clip.dataset.transitionStart : clip.dataset.transitionEnd);
  return { layer, edge, duration: replaced > 0 ? replaced : null, width, top: rect.top, height: rect.height, left: edge === "start" ? rect.left : rect.right - width };
}
