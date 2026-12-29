import type { z } from "zod";
import type { viewerLayerSchema, pointSchema } from "../lib/scene";

export type ViewerLayer = z.infer<typeof viewerLayerSchema>;
export type Point = z.infer<typeof pointSchema>;
export type Matrix = ViewerLayer["matrix"];
export type ViewerTool = "select" | "hand" | "text" | "rect" | "ellipse" | "track" | "camera";
export type TransformMode = "move" | "scale" | "rotate" | "orbit";

export interface TransformDraft {
  layer: ViewerLayer;
  position: ViewerLayer["position"];
  scale: ViewerLayer["scale"];
  rotation: number;
  tilt?: Point;
  matrix: Matrix;
  quad: ViewerLayer["quad"];
}

export interface CanvasGesture {
  pointer: number;
  start: Point;
  current: Point;
  grab: Point;
  dragged: boolean;
  mode: TransformMode | "draw" | "pan" | "marquee" | "camera";
  layers: ViewerLayer[];
  selection: number[];
  click: number[];
  shift: boolean;
  alt: boolean;
}

export type TransformMotion = Pick<CanvasGesture, "start" | "current" | "mode" | "shift">;

export type CameraMotion = Pick<CanvasGesture, "start" | "current" | "shift" | "alt">;

export interface SnapGuides {
  x?: number;
  y?: number;
}

export interface TextEdit {
  layer: number | null;
  text: string;
  position: Point;
}

export interface CanvasLayout {
  width: number;
  height: number;
  scale: number;
  left: number;
  top: number;
}
