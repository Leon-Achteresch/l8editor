import type { Snapshot } from "../../types/editor";
import type { ExecuteCommand } from "../../inspector/types/properties";
import type { PlaybackSurface } from "../../playback/types/preview";

export interface PreviewPanelProps {
  comp: Snapshot["comp"];
  time: number;
  busy: boolean;
  playing: boolean;
  surface: PlaybackSurface;
  execute: ExecuteCommand;
  onPlayback: () => void;
}
