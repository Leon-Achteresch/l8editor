import { SelectionIndicator } from "@/components/motion/selection-indicator";
import { Button } from "@/components/ui/button";
import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { formatCommandShortcut } from "@/features/shell/lib/command-shortcut";
import { useWorkspaceView } from "./hooks/use-workspace-view";
import { LazyStudioPanels } from "./LazyStudioPanels";
import { openWorkspaceView, VIEW_SHORTCUT, WORKSPACE_VIEWS } from "./lib/workspace-views";
import "./workspace-view-switch.css";

export function WorkspaceViewSwitch() {
  const view = useWorkspaceView();
  const preload = () => { if (view === "editor") void LazyStudioPanels.preload(); };
  return <div {...guideAnchor("header.view")} className="workspace-view-switch" data-studio-control="segmented" role="group" aria-label="Ansicht" onPointerEnter={preload} onFocus={preload}>
    {WORKSPACE_VIEWS.map(({ id, label }) => <Button key={id} variant="ghost" aria-pressed={id === view} aria-keyshortcuts={id === view ? undefined : "Control+Shift+B Meta+Shift+B"}
      title={id === view ? undefined : formatCommandShortcut(VIEW_SHORTCUT)} onClick={() => { if (id !== view) openWorkspaceView(id); }}>
      {id === view && <SelectionIndicator layoutId="workspace-view" />}{label}
    </Button>)}
  </div>;
}
