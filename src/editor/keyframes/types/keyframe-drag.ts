import type { ExecuteCommand } from "../../inspector/types/properties";

export interface KeyframeDragTarget {
  comp: number;
  layer: number;
  prop: number;
  keyTime: number;
  time: number;
  duration: number;
  frameRate: number;
  selected: boolean;
  selection: () => number[][];
  disabled: boolean;
  execute: ExecuteCommand;
}

export interface KeyframeTransform {
  offset: number;
  scale: number;
  anchor: number;
}

export interface KeyframeDragRange {
  first: number;
  last: number;
  smallestGap: number;
}

export interface KeyframeDragGesture extends KeyframeDragRange {
  pointer: number;
  x: number;
  width: number;
  root: HTMLElement;
  transform: KeyframeTransform;
  started: boolean;
}
