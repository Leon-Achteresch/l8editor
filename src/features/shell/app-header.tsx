import { ProjectMenu } from "./project-menu";
import { Button } from "@/components/ui/button";
import { SettingsPopover } from "@/features/preferences/settings-popover";
import { MessageSquareText, Search } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { useContext, useState } from "react";
import { AccountControlContext } from "@/auth/lib/account-control-context";
import { WindowControls } from "./window-controls";
import { usesMacWindowHeader, usesCustomWindowControls } from "./lib/window-platform";
import { WorkspaceSearch } from "./workspace-search";
import { useEditorVisible } from "@/editor/hooks/use-editor-visible";

import type { AppHeaderProps } from "./types/app-header";

export function AppHeader({ editorSlotRef, chatOpen, onChatToggle }: AppHeaderProps) {
  const macHeader = usesMacWindowHeader();
  const customControls = usesCustomWindowControls();
  const [searchOpen, setSearchOpen] = useState(false);
  const editorVisible = useEditorVisible();
  const accountControl = useContext(AccountControlContext);

  return <header className={`app-header${customControls ? " app-header-custom-controls" : ""}${macHeader ? " app-header-mac" : ""}`} data-tauri-drag-region>
    <ProjectMenu onSearch={() => setSearchOpen(true)} />
    <div className="app-header-editor" ref={editorSlotRef} hidden={!editorVisible} inert={!editorVisible} />
    <Button variant="secondary" className="app-header-search" onClick={() => setSearchOpen(true)} aria-haspopup="dialog" aria-keyshortcuts="Control+Shift+P Meta+Shift+P" title="Befehlszentrale · Strg/Cmd + Umschalt + P">
      <Search size={14} strokeWidth={1.75} /><span>Befehle suchen …</span>
    </Button>
    <nav aria-label="Hauptnavigation" className="app-header-actions">
      <IconButton className="app-icon-button" title="KI-Chat" tooltip="Probleme und Ideen als Issue melden" icon={<MessageSquareText size={16} strokeWidth={1.75} />} aria-pressed={chatOpen} onClick={onChatToggle} />
      <SettingsPopover />
      {accountControl && <div className="app-header-account">{accountControl}</div>}
    </nav>
    {customControls && <WindowControls />}
    <WorkspaceSearch open={searchOpen} onOpenChange={setSearchOpen} />
  </header>;
}
