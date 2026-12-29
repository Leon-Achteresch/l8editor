import { GlossaryHost } from "@/components/glossary/GlossaryHost";
import { ProjectMenu } from "./project-menu";
import { Button } from "@/components/ui/button";
import { MessageSquareText, Search, Settings } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { useState } from "react";
import { formatCommandShortcut } from "./lib/command-shortcut";
import { WindowControls } from "./window-controls";
import { usesMacWindowHeader, usesCustomWindowControls } from "./lib/window-platform";
import { WorkspaceSearch } from "./workspace-search";
import { useEditorVisible } from "@/editor/hooks/use-editor-visible";
import { StudioPaneToggles } from "@/features/studio/shell/StudioPaneToggles";
import { WorkspaceViewSwitch } from "@/features/studio/shell/WorkspaceViewSwitch";

import type { AppHeaderProps } from "./types/app-header";

export function AppHeader({ editorSlotRef, studio, chatOpen, onChatToggle }: AppHeaderProps) {
  const macHeader = usesMacWindowHeader();
  const customControls = usesCustomWindowControls();
  const [searchOpen, setSearchOpen] = useState(false);
  const editorVisible = useEditorVisible();

  return <header className={`app-header${customControls ? " app-header-custom-controls" : ""}${macHeader ? " app-header-mac" : ""}`} data-tauri-drag-region>
    <ProjectMenu onSearch={() => setSearchOpen(true)} />
    {editorVisible && <WorkspaceViewSwitch />}
    <div className="app-header-editor" ref={editorSlotRef} hidden={!editorVisible} inert={!editorVisible} />
    <Button variant="secondary" className="app-header-search" onClick={() => setSearchOpen(true)} aria-haspopup="dialog" aria-keyshortcuts="Control+Shift+P Meta+Shift+P" title={`Befehlszentrale · ${formatCommandShortcut("Cmd+Shift+P")}`}>
      <Search size={14} strokeWidth={1.75} /><span>Befehle suchen …</span>
    </Button>
    <nav aria-label="Hauptnavigation" className="app-header-actions">
      {studio ? <StudioPaneToggles /> : <IconButton className="app-icon-button" title="KI-Chat" tooltip="Projekt bearbeiten lassen oder Problem melden" icon={<MessageSquareText size={16} strokeWidth={1.75} />} aria-pressed={chatOpen} onClick={onChatToggle} />}
      <IconButton className="app-icon-button" title="Einstellungen" tooltip="Einstellungen" icon={<Settings size={16} strokeWidth={1.75} />} onClick={() => { window.location.hash = "/settings/general"; }} />
    </nav>
    {customControls && <WindowControls />}
    <WorkspaceSearch open={searchOpen} onOpenChange={setSearchOpen} />
    <GlossaryHost />
  </header>;
}
