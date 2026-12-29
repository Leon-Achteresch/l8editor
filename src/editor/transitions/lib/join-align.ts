import { wholeFrames } from "./edge-time";
import type { JoinAlign } from "../types/transitions";

export const ALIGN_OPTIONS: { value: JoinAlign; label: string }[] = [
  { value: "center", label: "Mittig auf dem Schnitt" },
  { value: "before", label: "Vor dem Schnitt" },
  { value: "after", label: "Nach dem Schnitt" },
];

export function joinAlign(window: readonly [number, number], cut: number, frameRate: number): JoinAlign | "" {
  const before = wholeFrames(cut - window[0], frameRate);
  const after = wholeFrames(window[1] - cut, frameRate);
  if (after === 0) return "before";
  if (before === 0) return "after";
  return before === Math.floor((before + after) / 2) ? "center" : "";
}
