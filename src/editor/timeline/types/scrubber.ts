import type { ExecuteCommand } from "../../types/properties";
import type { TimelineScrub } from "../../types/timeline-scrub";

export interface TimelineScrubberProps {
  max: number;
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
