import type { EditorWorkspaceState } from "@/editor/types/editor-workspace";
import type { TimelineViewSession } from "@/editor/timeline/types/view-state";
import type { StudioTarget } from "../../shell/types/studio-target";

export interface StudioWorkspaceProps {
  workspace: EditorWorkspaceState;
  timelineSession: TimelineViewSession;
}

export interface StudioPreviewProps extends StudioWorkspaceProps {
  onOpenProject: (path: string) => void;
}

export interface StudioPreviewNoticeProps {
  target: StudioTarget | null;
  busy: boolean;
  onOpen: (path: string) => void;
}
