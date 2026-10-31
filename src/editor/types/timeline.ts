import type { Snapshot } from "./editor";
import type { ExecuteCommand } from "./properties";
export interface TimelineProps {
  comp: Snapshot["comp"];
  time: number;
  selectedLayers: number[];
  busy: boolean;
  execute: ExecuteCommand;
}
