import { ProjectMenu } from "./project-menu";
import { MotionButton } from "@/components/interaction/MotionButton";
import { SettingsPopover } from "@/features/preferences/settings-popover";
import { Search } from "lucide-react";
import { useState } from "react";
import { WindowControls } from "./window-controls";
import { usesMacWindowHeader, usesCustomWindowControls } from "./lib/window-platform";
import { WorkspaceSearch } from "./workspace-search";

import type { AppHeaderProps } from "./types/app-header";

export function AppHeader({ editorSlotRef }: AppHeaderProps) {
  const macHeader = usesMacWindowHeader();
  const customControls = usesCustomWindowControls();
  const [searchOpen, setSearchOpen] = useState(false);

  return <header className={`app-header${customControls ? " app-header-custom-controls" : ""}${macHeader ? " app-header-mac" : ""}`} data-tauri-drag-region>
    <ProjectMenu onSearch={() => setSearchOpen(true)} />
    <div className="app-header-editor" ref={editorSlotRef} />
    <MotionButton className="app-header-search" onClick={() => setSearchOpen(true)} aria-haspopup="dialog" aria-keyshortcuts="Control+Shift+P Meta+Shift+P" title="Befehlszentrale · Strg/Cmd + Umschalt + P">
      <Search size={14} strokeWidth={1.75} /><span>Befehle suchen …</span>
    </MotionButton>
    <nav aria-label="Hauptnavigation" className="app-header-actions">
      <SettingsPopover />
    </nav>
    {customControls && <WindowControls />}
    <WorkspaceSearch open={searchOpen} onOpenChange={setSearchOpen} />
  </header>;
}
