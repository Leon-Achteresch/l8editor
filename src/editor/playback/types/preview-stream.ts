export interface PreviewPixels {
  frame: number;
  width: number;
  height: number;
  rgba: Uint8ClampedArray<ArrayBuffer>;
}

export interface PreviewStreamOptions {
  comp: number;
  frames: number[];
  frameRate: number;
  maxSide: number;
  signal: AbortSignal;
  onFrame: (frame: PreviewFrame) => Promise<void>;
}

export interface PreviewReference {
  frame: number;
  sourceFrame: number;
}

export type PreviewFrame = PreviewPixels | PreviewReference;
