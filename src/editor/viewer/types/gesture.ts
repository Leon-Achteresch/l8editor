import type { ViewerCommand } from "./viewer-command";
import type { CanvasGesture, SnapGuides, TransformDraft, ViewerLayer, ViewerTool } from "./scene";
import type { LayerLink } from "./layer-link";

export interface GestureView {
  gesture: CanvasGesture;
  drafts: TransformDraft[];
  guides: SnapGuides;
}

export interface GestureScene {
  comp: { id: number; width: number; height: number; layers: readonly LayerLink[] };
  layers: ViewerLayer[];
  time: number;
  scale: number;
  snapping: boolean;
}

export interface GestureCommitContext extends GestureScene {
  selectedLayers: number[];
  tool: ViewerTool;
  color: string;
}

export type GestureCommit = ViewerCommand | null;
