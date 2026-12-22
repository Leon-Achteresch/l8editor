import type { AudioFadeContext } from "../audio-fades/types/audio-fades";
import type { ClipTimeContext } from "./clip-time";
import type { TimelineCutTool } from "./cut-tool";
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
}
export interface TimelineClipSettingsProps {
  clip: TimelineClip;
  tracks: TimelineTrack[];
  duration: number;
  frameRate: number;
  busy: boolean;
  audioFade?: AudioFadeContext;
  clipTime?: ClipTimeContext;
  onChange: (track: string, start: number, end: number) => Promise<boolean>;
}
