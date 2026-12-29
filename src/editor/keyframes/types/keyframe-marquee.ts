import type { ExecuteCommand } from "../../inspector/types/properties";

export interface MarqueeRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface KeyframeMarqueeOptions {
  comp?: number;
  busy: boolean;
  execute: ExecuteCommand;
}

export interface KeyframeMarqueeProps {
  rect: MarqueeRect;
}
