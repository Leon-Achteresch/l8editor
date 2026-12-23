import type { GuideAnchor } from "./guide";

export type HopReason = "target" | "open" | "confirm" | "pause" | "unlock" | "dialog" | "scroll" | "missing" | "wait";
export type ScrollDirection = "up" | "down" | "left" | "right";

export interface GuideRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GuideDrag {
  from: GuideRect;
  to: GuideRect;
}

export interface GuideHop {
  anchor: GuideAnchor;
  reason: HopReason;
  element: HTMLElement | null;
  rect: GuideRect | null;
  direction?: ScrollDirection;
  container?: HTMLElement;
  wanted?: GuideRect;
  value?: string;
  draft?: boolean;
  drag?: GuideDrag;
  lists?: GuideRect[];
}

export interface RouteContext {
  layer: number | null;
  selected: number[];
  playing: boolean;
  locked: boolean;
  open: boolean;
  duration: number;
  time: number;
}

export interface OffscreenPart {
  container: HTMLElement;
  direction: ScrollDirection;
}

export interface CardPlace {
  x: number;
  y: number;
}
