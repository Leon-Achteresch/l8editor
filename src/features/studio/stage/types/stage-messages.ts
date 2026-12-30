export type StageMediaKind = "image" | "svg" | "video" | "model";

export interface StageMedia {
  name: string;
  url: string;
  kind: StageMediaKind;
  width: number;
  height: number;
  duration: number;
}

export interface StageFont {
  family: string;
  weight: number;
  url: string;
}

export interface StageObject {
  name: string;
  kind: string;
  box: [number, number, number, number];
  world: [number, number, number];
  size: [number, number, number];
  distance: number;
  visible: number;
  text?: string;
}

export interface StageCameraTrack {
  fov: number[];
  position: [number, number, number][];
  quaternion: [number, number, number, number][];
  ground: { origin: [number, number, number]; normal: [number, number, number] } | null;
}

export interface StageJob {
  id: string;
  kind: "preview" | "render";
  code: string;
  width: number;
  height: number;
  fps: number;
  duration: number;
  transparent: boolean;
  samples: number;
  indexes: number[] | null;
  media: StageMedia[];
  fonts: StageFont[];
  camera: StageCameraTrack | null;
}

export type StageRequest =
  | { type: "start"; job: StageJob }
  | { type: "frame"; index: number; width?: number; height?: number }
  | { type: "layout"; index: number }
  | { type: "sound" };

export type StageReply =
  | { type: "ready"; frames: number; hasSound: boolean }
  | { type: "frame"; index: number; width: number; height: number; pixels: ArrayBuffer }
  | { type: "layout"; index: number; objects: StageObject[] }
  | { type: "sound"; samples: Float32Array | null }
  | { type: "failed"; message: string; line?: number }
  | { type: "log"; line: string };
