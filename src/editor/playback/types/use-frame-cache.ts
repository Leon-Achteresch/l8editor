import type { RefObject } from "react";
import type { Snapshot } from "../../types/editor";

export interface FrameCacheOptions {
  comp: Snapshot["comp"];
  source: unknown;
  canvasRef: RefObject<HTMLCanvasElement | null>;
}
