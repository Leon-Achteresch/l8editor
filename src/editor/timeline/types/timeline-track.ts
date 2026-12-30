import type { ClipTimeContext } from "./clip-time";
import type { TimelineCutTool } from "./cut-tool";
import type { useTimelineCutPreview } from "../hooks/use-timeline-cut-preview";
import type { TrackActions } from "./track-header";
import type { Snapshot } from "../../types/editor";
import type { ExecuteCommand } from "../../inspector/types/properties";

export interface TimelineTrack {
  id: string;
  name: string;
  kind: "video" | "audio";
  layers: number[];
}
export type TimelineClip = NonNullable<Snapshot["comp"]>["layers"][number];
export interface TimelineTrackProps extends TimelineCutTool {
  frameRate: number;
  track: TimelineTrack;
  label: string;
  clips: TimelineClip[];
  duration: number;
  busy: boolean;
  selectedLayers: number[];
  execute: ExecuteCommand;
  onDropClip: (layer: number, track: string, time: number, tolerance?: number) => void;
  actions: TrackActions;
  groups?: number[][];
}
export interface TimelineTrackClipProps extends Pick<TimelineTrackProps, "clips" | "duration" | "frameRate" | "busy" | "selectedLayers" | "execute" | "cutMode" | "groups"> {
  clip: TimelineClip;
  cut: ReturnType<typeof useTimelineCutPreview>;
  cutHover: boolean;
  peer?: number;
  hovered: boolean;
  onHover: (layer: number) => void;
}
export interface TimelineClipSettingsProps {
  clip: TimelineClip;
  tracks: TimelineTrack[];
  duration: number;
  frameRate: number;
  busy: boolean;
  clipTime?: ClipTimeContext;
  onChange: (track: string, start: number, end: number) => Promise<boolean>;
}
