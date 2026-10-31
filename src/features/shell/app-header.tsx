import { IconButton } from "@/components/interaction/IconButton";
import { Search, Settings } from "lucide-react";
import { useState } from "react";
import { uiPreferencesSchema, useUiStore } from "@/stores/ui-store";
import { WindowControls } from "./window-controls";
import { usesCustomWindowControls } from "./lib/window-platform";
import { WorkspaceSearch } from "./workspace-search";

export function AppHeader() {
  const customControls = usesCustomWindowControls();
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const theme = useUiStore((state) => state.theme);
  const setTheme = useUiStore((state) => state.setTheme);

  return <header className={`app-header${customControls ? " app-header-custom-controls" : ""}`} data-tauri-drag-region>
    <a className="app-header-brand" href="#/">l8editor</a>
    <button className="app-header-search" onClick={() => setSearchOpen(true)} aria-haspopup="dialog">
      <Search size={14} strokeWidth={1.75} /><span>Arbeitsbereich durchsuchen …</span>
    </button>
    <nav aria-label="Hauptnavigation" className="app-header-actions">
      <IconButton className="app-icon-button" title="Einstellungen" tooltip="Einstellungen" icon={<Settings size={16} strokeWidth={1.75} />} aria-expanded={settingsOpen} aria-controls="shell-settings" onClick={() => setSettingsOpen(!settingsOpen)} />
      <div id="shell-settings" className="app-settings" hidden={!settingsOpen}>
        <label>Appearance <select aria-label="Appearance" value={theme} onChange={(event) => setTheme(uiPreferencesSchema.shape.theme.parse(event.currentTarget.value))}>
          <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
        </select></label>
      </div>
    </nav>
    {customControls && <WindowControls />}
    {searchOpen && <WorkspaceSearch onClose={() => setSearchOpen(false)} />}
  </header>;
}
