import type { ExecuteCommand } from "../../types/properties";

export interface TimelineRulerProps {
  duration: number;
  frameRate: number;
  position: number;
  busy: boolean;
  active: boolean;
  execute: ExecuteCommand;
  onDraft: (time: number | null) => void;
}
