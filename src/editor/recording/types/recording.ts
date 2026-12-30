import type { ExecuteCommand } from "../../inspector/types/properties";
import type { PreviewClock } from "../../playback/types/preview";

export type RecorderPhase = "idle" | "asking" | "cueing" | "recording" | "saving";

export interface RecordingPlace {
  comp: number;
  time: number;
}

export interface RecorderOptions {
  comp: number | null;
  time: number;
  playAlong: boolean;
  playing: boolean;
  rolling: boolean;
  clock: PreviewClock;
  execute: ExecuteCommand;
  onPlay: () => void;
  onStop: () => void;
}

export interface RecordingPopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  comp: number | null;
  time: number;
  busy: boolean;
  playing: boolean;
  preparing: boolean;
  clock: PreviewClock;
  execute: ExecuteCommand;
  onPlayback: (shortcut?: unknown) => void;
}

export interface LevelReader {
  read: () => { peak: number; level: number };
  close: () => void;
}

export interface RecorderMeterProps {
  stream: MediaStream;
}
