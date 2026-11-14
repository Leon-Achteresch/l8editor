import type { Snapshot } from "../../types/editor";
import type { ExecuteCommand } from "../../inspector/types/properties";

export interface PreviewPanelProps {
  comp: Snapshot["comp"];
  time: number;
  busy: boolean;
  playing: boolean;
  execute: ExecuteCommand;
  onPlayback: () => void;
}
