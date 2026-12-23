import type { ExecuteCommand } from "../../inspector/types/properties";

export interface CompMarker {
  index: number;
  time: number;
  duration: number;
  comment: string;
  label: string;
}

export interface TimelineMarkersProps {
  markers: CompMarker[];
  comp: number;
  duration: number;
  frameRate: number;
  busy: boolean;
  execute: ExecuteCommand;
}

export interface TimelineMarkerProps extends Omit<TimelineMarkersProps, "markers"> {
  marker: CompMarker;
  crowded: boolean;
}

export interface MarkerFormProps extends Omit<TimelineMarkerProps, "crowded" | "duration" | "frameRate"> {
  onClose: () => void;
}

export interface MarkerRowProps {
  marker: CompMarker;
  frameRate: number;
  disabled: boolean;
  onJump: (marker: CompMarker) => void;
}

export interface Chapters {
  text: string;
  count: number;
  problem: string | null;
}
