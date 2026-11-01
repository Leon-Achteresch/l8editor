export interface PreviewPixels {
  frame: number;
  width: number;
  height: number;
  rgba: Uint8ClampedArray<ArrayBuffer>;
}

export interface PreviewStreamOptions {
  requestId?: string;
  comp: number;
  frames: number[];
  frameRate: number;
  maxSide: number;
  firstFrame?: number;
  signal: AbortSignal;
  onFrame: (frame: PreviewFrame) => Promise<void>;
}

export interface PreviewReference {
  frame: number;
  sourceFrame: number;
}

export interface PreviewPatch {
  offset: number;
  rgba: Uint8ClampedArray<ArrayBuffer>;
}

export interface PreviewDelta extends PreviewReference {
  width: number;
  height: number;
  patches: PreviewPatch[];
}

export interface PreviewStoredFrame {
  frame: number;
  block: number;
  sealed: boolean;
}

export type PreviewDecodedFrame = PreviewPixels | PreviewReference | PreviewDelta;
export type PreviewFrame = PreviewDecodedFrame | PreviewStoredFrame;
