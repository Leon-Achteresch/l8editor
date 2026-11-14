import type { Snapshot } from "../../types/editor";
import type { ExecuteCommand } from "../../inspector/types/properties";
import type { Point, ViewerLayer } from "./scene";

export interface TrackingPick {
  source: ViewerLayer;
  target: ViewerLayer;
  point: Point;
}

export interface TrackingSelection {
  context: TrackingContext;
  pick: TrackingPick;
}

export interface TrackingContext {
  key: string;
}

export interface TrackingRun {
  id: string;
  cancellation: Promise<boolean> | null;
}

export interface CanvasTrackingOptions {
  comp: NonNullable<Snapshot["comp"]>;
  layers: ViewerLayer[];
  selected: number[];
  time: number;
  busy: boolean;
  execute: ExecuteCommand;
}

export interface CanvasTrackingPanelProps {
  pick: TrackingPick;
  sourceName: string;
  targetName: string;
  time: number;
  end: number;
  busy: boolean;
  error?: string | null;
  cancelling?: boolean;
  onTrack: (featureSize: number) => Promise<boolean>;
  onCancel: () => void;
}
