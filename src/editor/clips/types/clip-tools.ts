export interface SpeedPoint {
  at: number;
  speed: number;
}

export interface SpeedPreset {
  id: string;
  label: string;
  points: SpeedPoint[];
}

export interface SpeedCurveProps {
  points: SpeedPoint[];
}

export interface SpeedPresetButtonProps {
  preset: SpeedPreset;
  selected: boolean;
  disabled: boolean;
  onSelect: (id: string) => void;
}

export type ClipAttribute = "transform" | "opacity" | "blend" | "effects" | "masks" | "styles" | "audio";
