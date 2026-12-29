import type { useEditorWorkspace } from "../hooks/use-editor-workspace";
import type { TimelineViewSession } from "../timeline/types/view-state";

export type EditorWorkspaceState = ReturnType<typeof useEditorWorkspace>;

export interface EditorDialogsProps {
  workspace: EditorWorkspaceState;
}

export interface EditorPanelsProps {
  workspace: EditorWorkspaceState;
  timelineSession: TimelineViewSession;
  layoutSlot: HTMLElement | null;
}
