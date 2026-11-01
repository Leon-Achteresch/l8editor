export interface EditorPixels {
  data: Uint8ClampedArray<ArrayBuffer>;
  width: number;
  height: number;
}

export type EditorFrame = string | EditorPixels;
