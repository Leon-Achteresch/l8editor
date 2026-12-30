export interface PicturePinOptions {
  comp: number;
  shown: boolean;
  active: boolean;
  width: number;
  height: number;
  onPin: (point: { x: number; y: number }) => void;
}
