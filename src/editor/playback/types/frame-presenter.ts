export type FramePixels = Uint8Array<ArrayBuffer> | Uint8ClampedArray<ArrayBuffer>;

export interface FramePresenter {
  prepare: (frame: number, pixels: FramePixels) => void;
  show: (frame: number, pixels: FramePixels) => void;
  reset: () => void;
  dispose: () => void;
}
