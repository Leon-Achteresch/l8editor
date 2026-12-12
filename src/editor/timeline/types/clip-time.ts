import type { ExecuteCommand } from "../../inspector/types/properties";
import type { TimelineClip } from "./timeline-track";

export interface ClipTimeContext {
  comp: number;
  execute: ExecuteCommand;
}

export interface TimelineClipTimeProps extends ClipTimeContext {
  clip: TimelineClip;
  disabled: boolean;
}
