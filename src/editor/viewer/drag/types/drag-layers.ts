import type { RefObject } from "react";
import type { Matrix } from "../../types/scene";

export interface DragLayer {
  id: number;
  width: number;
  height: number;
  offset: [number, number];
  scale: number;
  opacity: number;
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

export interface DragCompositor {
  draw: (placements: readonly DragPlacement[]) => void;
  dispose: () => void;
}

export type DragState = "idle" | "loading" | "ready" | "unsupported";

export interface DragCanvasProps {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  visible: boolean;
}
