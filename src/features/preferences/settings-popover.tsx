import { useState } from "react";
import { Activity, ArrowUpRight, RefreshCw, Settings } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { AppearanceSettings } from "./appearance-settings";
import "./preferences.css";

export function SettingsPopover() {
  const [open, setOpen] = useState(false);
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><IconButton className="app-icon-button" title="Einstellungen" tooltip="Einstellungen" icon={<Settings size={16} strokeWidth={1.75} />} /></PopoverTrigger>
    <PopoverContent align="end" sideOffset={10} className="settings-popover" aria-label="Einstellungen">
      <header><span className="settings-eyebrow">DEIN ARBEITSBEREICH</span><h2>Einstellungen</h2></header>
      <section aria-labelledby="quick-appearance"><h3 id="quick-appearance">Erscheinungsbild</h3><AppearanceSettings /></section>
      <div className="settings-quick-links">
        <a href="#/settings/desktop" onClick={() => setOpen(false)}><RefreshCw size={17} /><span><strong>App & Updates</strong><small>Version und Desktop-Funktionen</small></span><ArrowUpRight size={15} /></a>
        <a href="#/settings/health" onClick={() => setOpen(false)}><Activity size={17} /><span><strong>Systemstatus</strong><small>Verbindungen im Überblick</small></span><ArrowUpRight size={15} /></a>
      </div>
      <footer>Dein Design wird automatisch gespeichert.</footer>
    </PopoverContent>
  </Popover>;
}
