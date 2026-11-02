import { useState } from "react";
import { cutTime } from "../lib/cut-time";
import type { CutPointerEvent, CutPreviewLayer, CutPreviewOptions, CutPreviewPosition } from "../types/cut-preview";

export function useTimelineCutPreview({ cutMode, duration, frameRate, pendingCut, onCut }: CutPreviewOptions) {
  const [hover, setHover] = useState<CutPreviewPosition | null>(null);
  const locate = (layer: CutPreviewLayer, event: CutPointerEvent) => {
    const rect = event.currentTarget.closest(".layer-time-cell, .timeline-track-clips")?.getBoundingClientRect();
    if (!rect) return;
    const time = cutTime(event.clientX, rect.left, rect.width, duration, frameRate);
    if (time === null) return;
    const valid = !layer.switches?.locked && time > layer.in && time < layer.out;
    setHover((previous) => previous?.layer === layer.id && previous.time === time && previous.valid === valid
      ? previous : { layer: layer.id, time, valid });
  };
  const preview = cutMode ? hover ?? (pendingCut ? { ...pendingCut, valid: true } : null) : null;
  const cut = (layer: CutPreviewLayer, clientX: number, target: HTMLElement) => {
    if (!cutMode || layer.switches?.locked) return;
    const rect = target.closest(".layer-time-cell, .timeline-track-clips")?.getBoundingClientRect();
    if (!rect) return;
    const time = cutTime(clientX, rect.left, rect.width, duration, frameRate);
    if (time !== null && time > layer.in && time < layer.out) onCut?.(layer.id, time);
  };
  return { preview, locate, leave: () => setHover(null), cut };
}
