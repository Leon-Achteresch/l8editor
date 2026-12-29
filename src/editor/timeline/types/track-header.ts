import type { ExecuteCommand } from "../../inspector/types/properties";
import type { TimelineClip, TimelineTrack } from "./timeline-track";

export interface TrackActions {
  rename: (track: string, name: string) => void;
  move: (track: string, by: -1 | 1) => void;
  remove: (track: string) => void;
  canMove: (track: string, by: -1 | 1) => boolean;
}

export interface TrackHeaderProps {
  track: TimelineTrack;
  label: string;
  clips: TimelineClip[];
  busy: boolean;
  actions: TrackActions;
  execute: ExecuteCommand;
}

export interface TrackMenuProps {
  track: TimelineTrack;
  label: string;
  busy: boolean;
  actions: TrackActions;
  onRename: () => void;
}

export interface TrackNameFieldProps {
  name: string;
  onCommit: (name: string) => void;
  onClose: () => void;
}
