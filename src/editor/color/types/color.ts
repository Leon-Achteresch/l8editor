import type { ExecuteCommand } from "../../inspector/types/properties";
import type { Snapshot } from "../../types/editor";

export interface ColorControl {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  initial: number;
  term?: string;
}

export interface ColorState {
  present: boolean;
  enabled: boolean;
  values: Record<string, number>;
  animated: string[];
  lut: string | null;
}

export interface ColorPanelProps {
  comp: Snapshot["comp"];
  project: Snapshot["project"] | null;
  active: boolean;
  playing: boolean;
  revision: number;
  execute: ExecuteCommand;
  onCompare: () => void;
}

export interface ColorSliderProps {
  control: ColorControl;
  value: number;
  animated: boolean;
  disabled: boolean;
  onChange: (id: string, value: number) => void;
}

export interface ColorCorrectionOptions {
  comp: number;
  layers: number[];
  time: number;
  active: boolean;
  revision: number;
  execute: ExecuteCommand;
}

export interface ColorPicture {
  width: number;
  height: number;
  src: string;
}

export interface CompareViewProps {
  before: ColorPicture;
  after: ColorPicture;
}

export interface PendingCorrection {
  target: Pick<ColorCorrectionOptions, "comp" | "layers">;
  values: Record<string, number>;
}
