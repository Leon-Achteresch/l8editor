import { useEffect, useMemo } from "react";
import type { ProjectMenuAction } from "@/features/shell/types/project-menu";
import { openWorkspaceView, otherWorkspaceView, takeViewAction, VIEW_SHORTCUT } from "../lib/workspace-views";
import { useWorkspaceView } from "./use-workspace-view";

const EDITOR_ONLY = /^(?:panel\.|(?:comp\.settings|app\.find|color\.adjust|effect\.apply|anim\.applyBuiltinPreset)$)/;

export function useViewActions(actions: ProjectMenuAction[], studio: boolean) {
  const view = useWorkspaceView();
  useEffect(() => { if (view === "editor") takeViewAction()?.(); }, [view]);
  return useMemo((): ProjectMenuAction[] => {
    const other = otherWorkspaceView(view);
    const inEditor = (action: ProjectMenuAction) => ({ ...action, onSelect: () => openWorkspaceView("editor", action.onSelect) });
    return [
      ...actions.map((action) => studio && EDITOR_ONLY.test(action.id) ? inEditor(action) : action),
      { id: "app.view", label: `${other.label} öffnen`, group: "Fenster", hint: VIEW_SHORTCUT, keywords: ["Ansicht", "wechseln", "Chat", "KI"], onSelect: () => openWorkspaceView(other.id) },
    ];
  }, [actions, view, studio]);
}
