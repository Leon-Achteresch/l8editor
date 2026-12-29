import type { useEditorWorkspace } from "../hooks/use-editor-workspace";

export type EditorWorkspaceState = ReturnType<typeof useEditorWorkspace>;

export interface EditorDialogsProps {
  workspace: EditorWorkspaceState;
}

export interface EditorPanelsProps {
  workspace: EditorWorkspaceState;
  layoutSlot: HTMLElement | null;
}
