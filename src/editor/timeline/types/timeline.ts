import type { TimelineCutTool } from "./cut-tool";
import type { Snapshot } from "../../types/editor";
import type { ExecuteCommand, SelectedKey } from "../../inspector/types/properties";
import type { PreviewClock } from "../../playback/types/preview";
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
  toolsSlot?: HTMLElement | null;
  active?: boolean;
}
