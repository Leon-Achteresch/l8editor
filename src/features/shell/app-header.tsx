import { ProjectMenu } from "./project-menu";
import { MotionButton } from "@/components/interaction/MotionButton";
import { MotionSelect } from "@/components/interaction/MotionSelect";
import { IconButton } from "@/components/interaction/IconButton";
import { Search, Settings } from "lucide-react";
import { useState } from "react";
import { uiPreferencesSchema, useUiStore } from "@/stores/ui-store";
import { WindowControls } from "./window-controls";
import { usesMacWindowHeader, usesCustomWindowControls } from "./lib/window-platform";
import { WorkspaceSearch } from "./workspace-search";

import type { AppHeaderProps } from "./types/app-header";

export function AppHeader({ editorSlotRef }: AppHeaderProps) {
  const macHeader = usesMacWindowHeader();
  const customControls = usesCustomWindowControls();
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const theme = useUiStore((state) => state.theme);
  const setTheme = useUiStore((state) => state.setTheme);

  return <header className={`app-header${customControls ? " app-header-custom-controls" : ""}${macHeader ? " app-header-mac" : ""}`} data-tauri-drag-region>
    <ProjectMenu />
    <div className="app-header-editor" ref={editorSlotRef} />
    <MotionButton className="app-header-search" onClick={() => setSearchOpen(true)} aria-haspopup="dialog">
      <Search size={14} strokeWidth={1.75} /><span>Arbeitsbereich durchsuchen …</span>
    </MotionButton>
    <nav aria-label="Hauptnavigation" className="app-header-actions">
      <IconButton className="app-icon-button" title="Einstellungen" tooltip="Einstellungen" icon={<Settings size={16} strokeWidth={1.75} />} aria-expanded={settingsOpen} aria-controls="shell-settings" onClick={() => setSettingsOpen(!settingsOpen)} />
      <div id="shell-settings" className="app-settings" hidden={!settingsOpen}>
        <label>Appearance <MotionSelect aria-label="Appearance" value={theme} onChange={(event) => setTheme(uiPreferencesSchema.shape.theme.parse(event.currentTarget.value))}>
          <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
        </MotionSelect></label>
        <a className="mt-4 block text-xs text-foreground" href="#/settings/desktop" onClick={() => setSettingsOpen(false)}>App & Updates</a>
      </div>
    </nav>
    {customControls && <WindowControls />}
    <WorkspaceSearch open={searchOpen} onOpenChange={setSearchOpen} />
  </header>;
}
