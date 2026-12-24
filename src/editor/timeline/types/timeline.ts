import type { TimelineCutTool } from "./cut-tool";
import type { Snapshot } from "../../types/editor";
import type { ExecuteCommand, SelectedKey } from "../../inspector/types/properties";
import type { FrameCache } from "../../playback/types/frame-cache";
import type { PreviewClock } from "../../playback/types/preview";
import type { TimelineScrub } from "./timeline-scrub";
export interface TimelineProps extends TimelineCutTool {
  onTemplates?: () => void;
  comp: Snapshot["comp"];
  time: number;
  selectedLayers: number[];
  selectedKeys?: SelectedKey[];
  busy: boolean;
  execute: ExecuteCommand;
  clock?: PreviewClock;
  cache?: FrameCache;
  scrub?: TimelineScrub;
  toolsSlot?: HTMLElement | null;
  active?: boolean;
}
