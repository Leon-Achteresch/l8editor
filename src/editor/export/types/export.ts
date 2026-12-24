import type { Snapshot } from "../../types/editor";
import type { ExecuteCommand } from "../../inspector/types/properties";

export interface ExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Snapshot["project"] | null;
  comp: Snapshot["comp"];
  busy: boolean;
  engineError?: string | null;
  execute: ExecuteCommand;
}

export interface ExportOptions {
  timeSpan: string;
  start: string;
  end: string;
  resolution: string;
  frameRate: string;
  quality: string;
  bitrate: string;
  audio: string;
  sampleRate: string;
  audioChannels: string;
  transparency: boolean;
  motionBlur: boolean;
  proresProfile: string;
}

export interface ExportFrameSize {
  width: number;
  height: number;
  frameRate: number;
}

export interface ExportPreset {
  id: string;
  label: string;
  format: string;
  ratios: string[];
}

export interface ExportCompositionChoice {
  id: number;
  name: string;
}

export interface ExportMoreCompositionsProps {
  choices: ExportCompositionChoice[];
  chosen: number[];
  disabled: boolean;
  onChange: (chosen: number[]) => void;
}

export interface CompositionExportDialogProps extends ExportDialogProps {
  lastFolder?: string;
  onExportStarted?: (folder: string, since: number) => void;
}

export interface ExportAdvancedOptionsProps {
  options: ExportOptions;
  onChange: (options: ExportOptions) => void;
  disabled: boolean;
}
