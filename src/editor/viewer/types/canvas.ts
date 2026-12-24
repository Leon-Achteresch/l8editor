import type { KeyboardEvent, PointerEvent, ReactNode, RefObject } from "react";
import type { Snapshot } from "../../types/editor";
import type { EditorFrame } from "../../types/frame";
import type { ExecuteCommand, PropertyGroup } from "../../inspector/types/properties";
import type { LiveValue } from "../../playback/types/live-value";
import type { PlaybackSurface } from "../../playback/types/preview";
import type { TimelineCutController } from "../../timeline/types/cut-tool";
import type { GestureView } from "./gesture";
import type { CanvasGesture, CanvasLayout, Point, TextEdit, TransformMode, ViewerLayer, ViewerTool } from "./scene";

export interface CompositionCanvasProps {
  comp: NonNullable<Snapshot["comp"]>;
  frame: EditorFrame | null;
  layers: ViewerLayer[];
  selectedLayers: number[];
  time: number;
  busy: boolean;
  execute: ExecuteCommand;
  playback?: PlaybackSurface;
  cutTool?: TimelineCutController;
  layerTree?: PropertyGroup;
}

export interface CanvasToolbarProps {
  color: string;
  onColor: (color: string) => void;
  scale: number;
  onZoom: (factor: number | null) => void;
  grid: boolean;
  onGrid: () => void;
  snapping: boolean;
  onSnapping: () => void;
  selectedLayers: number[];
  busy: boolean;
  execute: ExecuteCommand;
}

export interface CanvasSelectionProps {
  layers: ViewerLayer[];
  selected: number[];
  width: number;
  height: number;
  scale: number;
  busy: boolean;
  onTransform: BeginTransform;
}

export type BeginTransform = (event: PointerEvent<HTMLButtonElement>, mode: TransformMode) => void;

export interface CanvasOrbitHandleProps {
  busy: boolean;
  onTransform: BeginTransform;
}

export interface CanvasHandleProps extends CanvasOrbitHandleProps {
  corner: number | null;
}

export interface CanvasStageProps {
  stageRef: RefObject<HTMLDivElement | null>;
  layout: CanvasLayout;
  pan: LiveValue<Point>;
  hintId: string;
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  delegate?: string;
  children: ReactNode;
}

export interface CanvasGestureLayerProps {
  view: LiveValue<GestureView | null>;
  layers: ViewerLayer[];
  selectedLayers: number[];
  playing: boolean;
  busy: boolean;
  tool: ViewerTool;
  color: string;
  width: number;
  height: number;
  scale: number;
  trackPoint?: Point;
  onTransform: BeginTransform;
}

export interface CanvasTextEditorProps {
  edit: TextEdit;
  busy: boolean;
  onSave: (text: string) => Promise<boolean>;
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
  pan: LiveValue<Point>;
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
