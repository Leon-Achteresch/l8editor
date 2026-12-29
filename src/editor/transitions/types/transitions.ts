import type { z } from "zod";
import type { ExecuteCommand } from "../../inspector/types/properties";
import type { TimelineLayer } from "../../timeline/types/row";
import type { clipEdgeSchema, fadeCurveSchema, transitionDirectionSchema, transitionKindSchema } from "../lib/transition-schema";

export type TransitionKind = z.infer<typeof transitionKindSchema>;
export type TransitionDirection = z.infer<typeof transitionDirectionSchema>;
export type FadeCurve = z.infer<typeof fadeCurveSchema>;
export type ClipEdge = z.infer<typeof clipEdgeSchema>;
export type EdgeSide = "start" | "end";
export type EdgeMedium = "video" | "audio";

export interface TransitionSettings {
  kind: TransitionKind;
  direction: TransitionDirection;
  curve: FadeCurve;
  duration: number;
}

export interface EdgeContext {
  clip: TimelineLayer;
  side: EdgeSide;
  medium: EdgeMedium;
  start: number;
  end: number;
  frameRate: number;
  disabled: boolean;
  execute: ExecuteCommand;
}

export interface ClipEdgesProps {
  clip: TimelineLayer;
  start: number;
  end: number;
  duration: number;
  frameRate: number;
  reachable: boolean;
  busy: boolean;
  rowClips?: TimelineLayer[];
  execute: ExecuteCommand;
}

export interface FadeEdgeProps extends EdgeContext {
  edge?: ClipEdge;
  limit: number;
  reachable: boolean;
}

export interface JoinedEdgeProps extends EdgeContext {
  edge: ClipEdge;
  range: [number, number];
}

export interface FadeCurveShapeProps {
  curve: FadeCurve;
  side: EdgeSide;
  medium: EdgeMedium;
}

export interface TransitionFormProps extends Omit<EdgeContext, "start" | "end"> {
  edge: ClipEdge;
  onRemoved: () => void;
}

export type JoinGrip = "before" | "after" | "move";

export interface JoinShares {
  before: number;
  after: number;
}

export type JoinLimits = readonly [number, number];

export type JoinAlign = "center" | "before" | "after";

export interface EdgeReadoutProps {
  seconds: number;
  frameRate: number;
  align: EdgeSide | "center";
}
