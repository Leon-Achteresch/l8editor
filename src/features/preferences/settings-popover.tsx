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
    <PopoverContent align="end" sideOffset={8} className="settings-popover" aria-label="Einstellungen">
      <section className="settings-popover-section" aria-labelledby="quick-appearance">
        <h2 id="quick-appearance">Erscheinungsbild</h2>
        <AppearanceSettings />
      </section>
      <nav className="settings-popover-links" aria-label="Einstellungsbereiche">
        <a href="#/settings/desktop" onClick={() => setOpen(false)}><RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" /><span>App & Updates</span><ArrowUpRight size={13} aria-hidden="true" /></a>
        <a href="#/settings/health" onClick={() => setOpen(false)}><Activity size={14} strokeWidth={1.75} aria-hidden="true" /><span>Systemstatus</span><ArrowUpRight size={13} aria-hidden="true" /></a>
      </nav>
    </PopoverContent>
  </Popover>;
}
