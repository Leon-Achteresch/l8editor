import type { PointerEvent, RefObject } from "react";
import type { Snapshot } from "../../types/editor";
import type { ExecuteCommand } from "../../types/properties";
import type { PlaybackSurface } from "../../playback/types/preview";
import type { CanvasGesture, CanvasLayout, Point, TextEdit, TransformMode, ViewerLayer, ViewerTool } from "./scene";

export interface CompositionCanvasProps {
  comp: NonNullable<Snapshot["comp"]>;
  frame: string | null;
  layers: ViewerLayer[];
  selectedLayers: number[];
  time: number;
  busy: boolean;
  execute: ExecuteCommand;
  playback?: PlaybackSurface;
}

export interface CanvasToolbarProps {
  canTrack: boolean;
  tool: ViewerTool;
  onTool: (tool: ViewerTool) => void;
  busy: boolean;
  color: string;
  onColor: (color: string) => void;
  scale: number;
  onZoom: (factor: number | null) => void;
  grid: boolean;
  onGrid: () => void;
  snapping: boolean;
  onSnapping: () => void;
}

export interface CanvasSelectionProps {
  layers: ViewerLayer[];
  selected: number[];
  width: number;
  height: number;
  scale: number;
  busy: boolean;
  onTransform: (event: PointerEvent<HTMLButtonElement>, mode: TransformMode) => void;
}

export interface CanvasTextEditorProps {
  edit: TextEdit;
  busy: boolean;
  onSave: (text: string) => Promise<void>;
  onPreview: (text: string) => void;
  onCancel: () => void;
}

export interface CanvasInteractionOptions extends CompositionCanvasProps {
  onTrackPoint: (point: Point) => void;
  stageRef: RefObject<HTMLDivElement | null>;
  viewportRef: RefObject<HTMLDivElement | null>;
  layout: CanvasLayout;
  tool: ViewerTool;
  setTool: (tool: ViewerTool) => void;
  color: string;
  snapping: boolean;
  setPan: (pan: Point) => void;
  pan: Point;
  onFit: () => void;
}

export interface CanvasOverlaysProps {
  trackPoint?: Point;
  gesture: CanvasGesture | null;
  tool: ViewerTool;
  color: string;
  width: number;
  height: number;
  guides: { x?: number; y?: number };
}
