import { useEffect, useMemo, useRef } from "react";
import type { ProjectMenuAction } from "@/features/shell/types/project-menu";
import { openWorkspaceView, otherWorkspaceView, VIEW_SHORTCUT } from "../lib/workspace-views";
import { useWorkspaceView } from "./use-workspace-view";

const EDITOR_ONLY = /^(?:panel\.|(?:comp\.settings|app\.find|color\.adjust|effect\.apply|anim\.applyBuiltinPreset)$)/;

export function useViewActions(actions: ProjectMenuAction[], studio: boolean) {
  const view = useWorkspaceView();
  const waiting = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (view !== "editor") return;
    const run = waiting.current;
    waiting.current = null;
    run?.();
  }, [view]);
  return useMemo((): ProjectMenuAction[] => {
    const other = otherWorkspaceView(view);
    const inEditor = (action: ProjectMenuAction) => ({ ...action, onSelect: () => { waiting.current = action.onSelect; openWorkspaceView("editor"); } });
    return [
      ...actions.map((action) => studio && EDITOR_ONLY.test(action.id) ? inEditor(action) : action),
      { id: "app.view", label: `${other.label} öffnen`, group: "Fenster", hint: VIEW_SHORTCUT, keywords: ["Ansicht", "wechseln", "Chat", "KI"], onSelect: () => openWorkspaceView(other.id) },
    ];
  }, [actions, view, studio]);
}
