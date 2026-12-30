import { useContext } from "react";
import { WorkspaceViewContext } from "../lib/workspace-view-context";

export function useWorkspaceView() {
  return useContext(WorkspaceViewContext);
}
