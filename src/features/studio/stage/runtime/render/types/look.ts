export type Triple = [number, number, number];

export type EnvironmentName = "studio" | "white" | "daylight" | "sunset" | "night" | "soft";

export interface Look {
  environment: EnvironmentName;
  background: string | [string, string] | null;
  exposure: number;
  light: number;
  sky: number;
  reflections: number;
  turn: number;
  keyFrom: Triple;
  keyColor: string;
  keySize: number;
  aperture: number;
  shutter: number;
  bloom: number;
  grain: number;
  vignette: number;
  contrast: number;
  saturation: number;
}

export interface Softbox {
  from: Triple;
  size: [number, number];
  color: string;
  power: number;
  edge?: number;
}

export interface Wash {
  from: Triple;
  color: string;
  power: number;
}

export interface EnvironmentPreset {
  top: string;
  horizon: string;
  bottom: string;
  power: number;
  ambient: number;
  softboxes: Softbox[];
  washes: Wash[];
  look: Omit<Look, "environment" | "turn" | "aperture" | "shutter" | "grain" | "contrast" | "saturation" | "exposure">;
}
