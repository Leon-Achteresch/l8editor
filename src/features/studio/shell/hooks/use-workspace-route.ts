import { useEffect, useState } from "react";
import { useMatch } from "@tanstack/react-router";
import { mayLeaveWorkspace } from "../lib/leave-workspace";
import { openWorkspaceView } from "../lib/workspace-views";
import type { WorkspaceView } from "../types/workspace-view";

export function useWorkspaceRoute(): { view: WorkspaceView; visible: boolean } {
  const editor = useMatch({ from: "/", shouldThrow: false });
  const studio = useMatch({ from: "/studio", shouldThrow: false });
  const wanted: WorkspaceView | null = studio ? "studio" : editor ? "editor" : null;
  const [view, setView] = useState(wanted);
  if (view === null && wanted !== null) setView(wanted);
  useEffect(() => {
    if (wanted === null || view === null || wanted === view) return;
    let current = true;
    void mayLeaveWorkspace().then((allowed) => {
      if (!current) return;
      if (allowed) setView(wanted);
      else openWorkspaceView(view);
    });
    return () => { current = false; };
  }, [wanted, view]);
  return { view: view ?? wanted ?? "editor", visible: wanted !== null };
}
