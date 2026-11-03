import type { TimelineCutTool } from "../timeline/types/cut-tool";
import type { Snapshot } from "./editor";
import type { ExecuteCommand, SelectedKey } from "./properties";
import type { PreviewClock } from "../playback/types/preview";
import type { TimelineScrub } from "./timeline-scrub";
export interface TimelineProps extends TimelineCutTool {
  comp: Snapshot["comp"];
  time: number;
  selectedLayers: number[];
  selectedKeys?: SelectedKey[];
  busy: boolean;
  execute: ExecuteCommand;
  clock?: PreviewClock;
  scrub?: TimelineScrub;
}
