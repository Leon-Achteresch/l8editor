import type { Color, Material } from "three";

export type Restore = () => void;

export type MaterialNumber = "opacity" | "roughness" | "metalness" | "emissiveIntensity" | "transmission" | "clearcoat" | "envMapIntensity";
export type MaterialColor = "color" | "emissive";
export type LooseMaterial = Material & Partial<Record<MaterialNumber, number>> & Partial<Record<MaterialColor, Color>>;
