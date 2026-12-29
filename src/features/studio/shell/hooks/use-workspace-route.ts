import { useState } from "react";
import { useMatch } from "@tanstack/react-router";
import type { WorkspaceView } from "../types/workspace-view";

export function useWorkspaceRoute(): { view: WorkspaceView; visible: boolean } {
  const editor = useMatch({ from: "/", shouldThrow: false });
  const studio = useMatch({ from: "/studio", shouldThrow: false });
  const [last, setLast] = useState<WorkspaceView>("editor");
  const current = studio ? "studio" : editor ? "editor" : null;
  if (current && current !== last) setLast(current);
  return { view: current ?? last, visible: current !== null };
}
