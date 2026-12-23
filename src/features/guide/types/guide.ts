import type anchors from "../lib/guide-anchors.json";
import type { GuideWorld } from "./guide-run";

export type GuideAnchor = keyof typeof anchors;
export type GuideProperty = "text" | "position" | "scale" | "rotation" | "opacity";
export type GuideLayerKind = "text" | "solid" | "shape" | "media";
export type GuidePreset = "fade" | "rise" | "slide" | "pop";
export type GuideDirection = "in" | "out";

export interface GuideAnchorInfo {
  label: string;
  via: GuideAnchor[];
  scope?: "layer";
  gesture?: "time";
  property?: GuideProperty;
  confirm?: GuideAnchor;
  opens?: GuideAnchor;
  needs?: GuideAnchor;
  missing?: string;
}

export type GuideGoal =
  | { kind: "comp"; width?: number; height?: number; duration?: number }
  | { kind: "addLayer"; layer: GuideLayerKind }
  | { kind: "select" }
  | { kind: "time"; at: number }
  | { kind: "value"; property: GuideProperty; value: number[] }
  | { kind: "keyframe"; property: GuideProperty; at: number; value: number[] }
  | { kind: "preset"; preset: GuidePreset; direction: GuideDirection }
  | { kind: "text"; text?: string }
  | { kind: "effect"; effect: string }
  | { kind: "timing"; start?: number; end?: number }
  | { kind: "play" }
  | { kind: "open"; anchor: GuideAnchor }
  | { kind: "export" };

export interface GuideTopic {
  id: string;
  title: string;
  build: (world: GuideWorld) => GuideDraft;
}

export interface GuideStep {
  text: string;
  anchor: GuideAnchor;
  done: GuideGoal;
}

export interface Guide {
  title: string;
  layer?: string | number;
  steps: GuideStep[];
}

export interface GuideDraft extends Guide {
  provisional?: boolean;
}
