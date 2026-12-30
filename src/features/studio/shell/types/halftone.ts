export interface HalftoneDot {
  light: number;
  accent?: boolean;
}

export type HalftonePicture = (x: number, y: number, time: number) => HalftoneDot;

export type HalftonePictureName = "app" | "beat" | "horizon" | "product" | "space" | "speech" | "type";

export interface HalftoneStroke {
  key: string;
  accent: boolean;
  width: number;
  path: string;
}

export interface StudioHalftoneProps {
  picture: HalftonePictureName;
  columns?: number;
  playing?: boolean;
}
