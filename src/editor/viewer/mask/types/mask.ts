import type { PointerEvent } from "react";
import type { ExecuteCommand } from "../../../inspector/types/properties";
import type { CanvasPreviewRequest } from "../../types/preview";
import type { Point, ViewerLayer } from "../../types/scene";

export interface MaskShape {
  vertices: Point[];
  in_tangents: Point[];
  out_tangents: Point[];
  closed: boolean;
  [extra: string]: unknown;
}

export interface LayerMask {
  uid: number;
  name: string;
  path: string;
  shape: MaskShape;
  featherPath: string;
  feather: Point;
}

export type TangentSide = "in" | "out";

export type MaskGrip =
  | { kind: "points"; indexes: number[]; pressed: number }
  | { kind: "tangent"; index: number; side: TangentSide }
  | { kind: "move" }
  | { kind: "outline" }
  | { kind: "scale"; corner: Point; anchor: Point }
  | { kind: "feather" };

export interface MaskDrag {
  pointer: number;
  grip: MaskGrip;
  from: Point;
  client: Point;
  dragged: boolean;
  mask: LayerMask;
  time: number;
}

export interface MaskPress {
  mask: number;
  index: number;
  at: number;
}

export interface MaskDraft {
  mask: number;
  shape: MaskShape;
  feather: Point;
}

export interface MaskMotion {
  from: Point;
  to: Point;
  shift: boolean;
  alt: boolean;
}

export interface PathSpot {
  segment: number;
  t: number;
  distance: number;
}

export interface MaskTarget {
  comp: number;
  layer: number;
  time: number;
}

export interface MaskHandlesProps {
  shape: MaskShape;
  feather: number;
  selected: number[];
  scale: number;
  project: (point: Point) => Point;
  onGrab: (event: PointerEvent, grip: MaskGrip) => void;
  onPoint: (event: PointerEvent, index: number) => void;
}

export interface MaskEditorProps {
  comp: number;
  layer: ViewerLayer;
  masks: LayerMask[];
  width: number;
  height: number;
  scale: number;
  time: number;
  busy: boolean;
  onPreview: (batch: CanvasPreviewRequest["batch"]) => void;
  onCommit: ExecuteCommand;
  onCancel: () => void;
  onClose: () => void;
}
