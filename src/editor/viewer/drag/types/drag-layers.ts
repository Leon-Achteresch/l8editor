import type { RefObject } from "react";
import type { LiveValue } from "../../../playback/types/live-value";
import type { Matrix } from "../../types/scene";

export interface DragLayer {
  id: number;
  width: number;
  height: number;
  offset: [number, number];
  scale: number;
  opacity: number;
  placed: boolean;
  pixels: Uint8Array<ArrayBuffer>;
}

export interface DragScene {
  width: number;
  height: number;
  below: Uint8Array<ArrayBuffer>;
  layers: DragLayer[];
  above: Uint8Array<ArrayBuffer> | null;
}

export interface DragPlacement {
  id: number;
  matrix: Matrix;
}

export interface PlacedLayer {
  clip: Float32Array<ArrayBuffer>;
  softness: [number, number];
}

export interface DragTexture {
  texture: WebGLTexture | null;
  width: number;
  height: number;
}

export interface LoadedDragScene {
  comp: { width: number; height: number };
  width: number;
  height: number;
  cover: PlacedLayer | null;
  below: DragTexture;
  above: DragTexture | null;
  layers: { layer: DragLayer; inverse: Matrix; image: DragTexture }[];
}

export interface DragCompositor {
  load: (scene: DragScene, comp: { width: number; height: number }, start: readonly DragPlacement[]) => boolean;
  draw: (placements: readonly DragPlacement[]) => void;
  unload: () => void;
  dispose: () => void;
}

export interface DragRequest {
  layers: readonly DragPlacement[];
  side: number;
  onUnavailable: () => void;
}

export type DragState = "idle" | "loading" | "ready" | "unsupported";

export interface DragCanvasProps {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  visible: LiveValue<boolean>;
  canvasKey: number;
}
