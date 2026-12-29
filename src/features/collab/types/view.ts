import type { ReactNode } from "react";
import type { PreviewClock } from "@/editor/playback/types/preview";
import type { ExecuteCommand } from "@/editor/inspector/types/properties";
import type { Snapshot } from "@/editor/types/editor";
import type { ViewerLayer } from "@/editor/viewer/types/scene";
import type { Participant, Pointer } from "./collab";

export interface CollabHostProps {
  snapshot: Snapshot | null;
  clock: PreviewClock;
  execute: ExecuteCommand;
}

export interface WhileCollaboratingProps {
  children: ReactNode;
}

export interface PeerViewerProps {
  comp: number;
  layers: ViewerLayer[];
  width: number;
  height: number;
  scale: number;
}

export interface PeerTimelineProps {
  comp: number;
  duration: number;
}

export interface PeerPointerProps {
  person: Participant;
  register: (id: number, element: HTMLElement | null) => void;
}

export interface PeerSelectionProps {
  layers: ViewerLayer[];
  width: number;
  height: number;
}

export interface PersonRowProps {
  person: Participant;
  you: number;
  hosting: boolean;
  onAction: (work: () => Promise<unknown>) => void;
}

export interface PersonBadgeProps {
  person: Participant;
}

export interface CollabFormProps {
  name: string;
  onDone: () => void;
}

export type PlacePointer = (pointer: Pointer) => readonly [number, number] | null;

export interface PeerPlayheadProps extends PeerTimelineProps {
  person: Participant;
}

export interface InviteCodeProps {
  code: string | null;
  seconds: number | null;
  onAction: (work: () => Promise<unknown>) => void;
}

export interface CollabNoticeProps {
  execute: ExecuteCommand;
}
