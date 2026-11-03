import { useContext, useRef } from "react";
import { createPortal } from "react-dom";
import { MousePointer2 } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuShortcut, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AppHeaderSlotContext } from "@/features/shell/lib/app-header-slot";
import { CANVAS_TOOLS } from "./lib/canvas-tools";
import type { CanvasToolMenuProps } from "./types/canvas-tool-menu";
import "./canvas-toolbar.css";

export function CanvasToolMenu({ tool = "select", onTool, onToolFocus, busy = false, canTrack = false }: CanvasToolMenuProps) {
  const headerSlot = useContext(AppHeaderSlotContext);
  const restoreFocus = useRef(false);
  const open = useRef(false);
  const active = CANVAS_TOOLS.find((item) => item.value === tool);
  const ActiveIcon = active?.icon ?? MousePointer2;
  const menu = <DropdownMenu onOpenChange={(next) => { open.current = next; }}>
    <DropdownMenuTrigger asChild>
      <IconButton className="app-icon-button canvas-tool-menu-trigger" icon={<ActiveIcon size={16} />} title="Werkzeuge" tooltip={onTool ? `${active?.title ?? "Auswählen"} · Werkzeug wechseln` : "Zuerst eine Komposition öffnen"} />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" sideOffset={8} className="l8-dropdown canvas-tool-menu" onCloseAutoFocus={(event) => {
      const selected = restoreFocus.current;
      restoreFocus.current = false;
      if (!selected || !onToolFocus) return;
      event.preventDefault();
      onToolFocus();
    }}>
      <DropdownMenuLabel>Werkzeuge</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={tool}>
        {CANVAS_TOOLS.map(({ value, title, icon: Icon, shortcut }) => <DropdownMenuRadioItem key={value} value={value} aria-label={title} aria-keyshortcuts={shortcut}
          disabled={!onTool || (busy && value !== "hand") || (value === "track" && !canTrack)} onSelect={() => {
            if (!open.current) return;
            open.current = false;
            restoreFocus.current = true;
            onTool?.(value);
          }}>
          <Icon size={15} aria-hidden="true" /><span>{title}</span>{shortcut && <DropdownMenuShortcut>{shortcut}</DropdownMenuShortcut>}
        </DropdownMenuRadioItem>)}
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>;
  return headerSlot ? createPortal(menu, headerSlot) : menu;
}
