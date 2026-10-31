import type { Snapshot } from "./editor";
import type { ExecuteCommand } from "./properties";
import type { PlaybackSurface } from "../playback/types/preview";

export interface PreviewPanelProps {
  comp: Snapshot["comp"];
  time: number;
  busy: boolean;
  playing: boolean;
  surface: PlaybackSurface;
  execute: ExecuteCommand;
  onPlayback: () => void;
}
