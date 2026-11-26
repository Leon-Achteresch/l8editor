import type { ExecuteCommand } from "../../inspector/types/properties";
import type { TimelineScrub } from "./timeline-scrub";

export interface TimelineScrubberProps {
  duration: number;
  frameRate: number;
  position: number;
  disabled: boolean;
  execute: ExecuteCommand;
  onDraft: (time: number | null) => void;
  scrub?: TimelineScrub;
}

export interface TimelineScrubPointer {
  id: number;
  left: number;
  width: number;
}
