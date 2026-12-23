import type { ColorControl } from "../types/color";

const bipolar = (id: string, label: string): ColorControl => ({ id, label, min: -100, max: 100, step: 1, initial: 0 });

export const LIGHT_CONTROLS: ColorControl[] = [
  { id: "exposure", label: "Belichtung", min: -5, max: 5, step: 0.05, initial: 0 },
  bipolar("contrast", "Kontrast"), bipolar("highlights", "Lichter"), bipolar("shadows", "Tiefen"), bipolar("whites", "Weiß"), bipolar("blacks", "Schwarz"),
];

export const COLOR_CONTROLS: ColorControl[] = [
  bipolar("temperature", "Wärme"), bipolar("tint", "Tönung"),
  { id: "saturation", label: "Sättigung", min: 0, max: 200, step: 1, initial: 100 },
  bipolar("vibrance", "Dynamik"),
];

export const LUT_STRENGTH: ColorControl = { id: "lutStrength", label: "Stärke", min: 0, max: 100, step: 1, initial: 100 };
