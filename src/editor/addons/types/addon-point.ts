export type AddonPoint = [number, number];

export interface PointDragOptions {
  point: AddonPoint;
  disabled: boolean;
  onChange: (point: AddonPoint) => void;
}
