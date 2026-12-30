import { PanelLeft, PanelRight } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { useStudioPanes } from "./hooks/use-studio-panes";

export function StudioPaneToggles() {
  const { sidebar, preview, toggleSidebar, togglePreview } = useStudioPanes();
  return <>
    <IconButton className="app-icon-button studio-list-toggle" title="Chatliste" tooltip={sidebar ? "Chatliste ausblenden" : "Chatliste einblenden"} icon={<PanelLeft size={16} strokeWidth={1.75} />} aria-pressed={sidebar} aria-keyshortcuts="Control+B Meta+B" onClick={toggleSidebar} />
    <IconButton className="app-icon-button studio-panel-toggle" title="Vorschau" tooltip={preview ? "Vorschau ausblenden" : "Vorschau einblenden"} icon={<PanelRight size={16} strokeWidth={1.75} />} aria-pressed={preview} onClick={togglePreview} />
  </>;
}
