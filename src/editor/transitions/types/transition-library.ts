import type { PointerEvent } from "react";
import type { ExecuteCommand } from "../../inspector/types/properties";
import type { EdgeSide, TransitionDirection, TransitionKind, TransitionSettings } from "./transitions";

export interface TransitionLibraryProps {
  execute: ExecuteCommand;
  busy: boolean;
  frameRate: number;
  selectedCount: number;
  active: boolean;
}

export interface TransitionTileProps {
  kind: TransitionKind;
  selected: boolean;
  standard: boolean;
  onSelect: (kind: TransitionKind) => void;
  onApply: () => void;
  onDragStart: (event: PointerEvent<HTMLElement>, kind: TransitionKind) => void;
}

export interface TransitionTarget {
  layer: number;
  edge: EdgeSide;
  duration: number | null;
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface TransitionDragState {
  kind: TransitionKind;
  x: number;
  y: number;
  target: TransitionTarget | null;
}

export interface TransitionDragOptions {
  settings: TransitionSettings;
  disabled: boolean;
  execute: ExecuteCommand;
}

export type TransitionScope = "both" | "start" | "end" | "cuts";

export interface TransitionSampleProps {
  kind: TransitionKind;
}

export interface TransitionDragPreviewProps {
  drag: TransitionDragState;
  direction: TransitionDirection;
}
