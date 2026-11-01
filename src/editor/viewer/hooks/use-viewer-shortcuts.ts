import { useEffect } from "react";
import { VIEWER_SHORTCUT_EVENT } from "../lib/viewer-shortcut-event";
import type { ViewerShortcutsOptions } from "../types/viewer-shortcuts";

export function useViewerShortcuts({ stageRef, busy, tool, setTool, cancel, onZoom, onGrid }: ViewerShortcutsOptions) {
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const handle = (event: Event) => {
      if (!(event instanceof CustomEvent) || busy) return;
      switch (event.detail) {
        case "view.zoomIn": onZoom(1.25); return;
        case "view.zoomOut": onZoom(1 / 1.25); return;
        case "editor.fit": onZoom(null); return;
        case "view.grid": onGrid(); return;
      }
      const next = event.detail === "editor.selectTool" ? "select"
        : event.detail === "editor.handTool" ? "hand"
        : event.detail === "editor.textTool" ? "text"
        : event.detail === "editor.shapeTool" ? (tool === "rect" ? "ellipse" : "rect") : null;
      if (!next) return;
      cancel();
      setTool(next);
      stage.focus();
    };
    stage.addEventListener(VIEWER_SHORTCUT_EVENT, handle);
    return () => stage.removeEventListener(VIEWER_SHORTCUT_EVENT, handle);
  }, [stageRef, busy, tool, setTool, cancel, onZoom, onGrid]);
}
