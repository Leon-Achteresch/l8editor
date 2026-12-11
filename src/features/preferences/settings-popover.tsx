import { useState } from "react";
import { Activity, ArrowUpRight, Plug, RefreshCw, Settings } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import "./preferences.css";

export function SettingsPopover() {
  const [open, setOpen] = useState(false);
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><IconButton className="app-icon-button" title="Einstellungen" tooltip="Einstellungen" icon={<Settings size={16} strokeWidth={1.75} />} /></PopoverTrigger>
    <PopoverContent align="end" sideOffset={8} className="settings-popover" aria-label="Einstellungen">
      <nav className="settings-popover-links" aria-label="Einstellungsbereiche">
        <a href="#/settings/desktop" onClick={() => setOpen(false)}><RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" /><span>App & Updates</span><ArrowUpRight size={13} aria-hidden="true" /></a>
        <a href="#/settings/mcp" onClick={() => setOpen(false)}><Plug size={14} strokeWidth={1.75} aria-hidden="true" /><span>MCP</span><ArrowUpRight size={13} aria-hidden="true" /></a>
        <a href="#/settings/health" onClick={() => setOpen(false)}><Activity size={14} strokeWidth={1.75} aria-hidden="true" /><span>Systemstatus</span><ArrowUpRight size={13} aria-hidden="true" /></a>
      </nav>
    </PopoverContent>
  </Popover>;
}
