import type { PointerEvent } from "react";
import type { TimelineCutTool } from "./cut-tool";
import type { TimelineLayer } from "./row";

export interface CutPreviewOptions extends TimelineCutTool {
  duration: number;
  frameRate: number;
}

export interface CutPreviewPosition {
  layer: number;
  time: number;
  valid: boolean;
}

export type CutPointerEvent = PointerEvent<HTMLElement>;
export type CutPreviewLayer = Pick<TimelineLayer, "id" | "in" | "out" | "switches">;

export interface TimelineCutPreviewProps {
  time: number;
  duration: number;
  frameRate: number;
  valid: boolean;
  pending?: boolean;
}
