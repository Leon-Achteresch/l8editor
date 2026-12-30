import type { EditorWorkspaceState } from "@/editor/types/editor-workspace";
import type { TimelineViewSession } from "@/editor/timeline/types/view-state";
import type { Snapshot } from "@/editor/types/editor";
import type { StudioTarget } from "../../shell/types/studio-target";

export interface StudioWorkspaceProps {
  workspace: EditorWorkspaceState;
  timelineSession: TimelineViewSession;
}

export interface StudioPreviewProps extends StudioWorkspaceProps {
  onOpenProject: (path: string) => void;
}

type StudioComposition = Snapshot["project"]["items"][number];

export interface StudioCompositionSelectProps {
  videos: StudioComposition[];
  scenes: StudioComposition[];
  comp: number;
  disabled: boolean;
  onOpen: (comp: number) => void;
}

export interface StudioPreviewNoticeProps {
  target: StudioTarget | null;
  busy: boolean;
  onOpen: (path: string) => void;
  onShowVideo?: () => void;
}

export interface StudioBuildingNoticeProps {
  answer: string;
  busy: boolean;
  onOpen: (path: string) => void;
}

export interface StudioVideoLengthProps {
  seconds: number;
  frameRate: number;
}
