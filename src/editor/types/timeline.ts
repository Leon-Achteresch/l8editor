import type { Snapshot } from "./editor";
import type { ExecuteCommand } from "./properties";
import type { PreviewClock } from "../playback/types/preview";
export interface TimelineProps {
  comp: Snapshot["comp"];
  time: number;
  selectedLayers: number[];
  busy: boolean;
  execute: ExecuteCommand;
  clock?: PreviewClock;
}
