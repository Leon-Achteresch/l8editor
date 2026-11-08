import type { PointerEvent } from "react";

export type LayerBarOperation = "move" | "in" | "out";
export interface LayerBarGesture {
  pointer: number;
  x: number;
  width: number;
  operation: LayerBarOperation;
}
export type LayerBarPointerEvent = PointerEvent<HTMLElement>;

export interface LayerBarPendingRange {
  start: number;
  end: number;
}
