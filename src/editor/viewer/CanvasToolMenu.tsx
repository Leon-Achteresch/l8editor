import { useRef } from "react";
import { MousePointer2, Scissors } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatCommandShortcut } from "@/features/shell/lib/command-shortcut";
import { CANVAS_TOOLS } from "./lib/canvas-tools";
import type { CanvasToolMenuProps } from "./types/canvas-tool-menu";
import "./canvas-toolbar.css";

const CUT_TOOL = "cut";
const CUT_TITLE = "Schneiden";

export function CanvasToolMenu({ tool = "select", onTool, onToolFocus, busy = false, canTrack = false, canMoveCamera = false, cutMode = false, canCut = false, onCut }: CanvasToolMenuProps) {
  const restoreFocus = useRef(false);
  const open = useRef(false);
  const active = CANVAS_TOOLS.find((item) => item.value === tool);
  const ActiveIcon = cutMode ? Scissors : active?.icon ?? MousePointer2;
  const activeTitle = cutMode ? CUT_TITLE : active?.title ?? "Auswählen";
  const choose = (apply: () => void) => {
    if (!open.current) return;
    open.current = false;
    restoreFocus.current = true;
    apply();
  };
  return <DropdownMenu onOpenChange={(next) => { open.current = next; }}>
    <DropdownMenuTrigger asChild>
      <IconButton className="canvas-tool-menu-trigger" icon={<ActiveIcon size={16} />} title="Werkzeuge" tooltip={onTool ? `${activeTitle} · Werkzeug wechseln` : "Zuerst eine Komposition öffnen"} />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" sideOffset={8} className="l8-dropdown canvas-tool-menu" onCloseAutoFocus={(event) => {
      const selected = restoreFocus.current;
      restoreFocus.current = false;
      if (!selected || !onToolFocus) return;
      event.preventDefault();
      onToolFocus();
    }}>
      <DropdownMenuLabel>Werkzeuge</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={cutMode ? CUT_TOOL : tool}>
        {CANVAS_TOOLS.map(({ value, title, icon: Icon, shortcut }) => <DropdownMenuRadioItem key={value} value={value} aria-label={title} aria-keyshortcuts={shortcut?.replace("Mod", "Control")}
          disabled={!onTool || (busy && value !== "hand") || (value === "track" && !canTrack) || (value === "camera" && !canMoveCamera)} onSelect={() => choose(() => onTool?.(value))}>
          <Icon size={15} aria-hidden="true" /><span>{title}</span>{shortcut && <DropdownMenuShortcut>{formatCommandShortcut(shortcut)}</DropdownMenuShortcut>}
          {value === "track" && !canTrack && <DropdownMenuShortcut className="tracking-normal">Zuerst folgende Ebene wählen</DropdownMenuShortcut>}
        </DropdownMenuRadioItem>)}
        <DropdownMenuSeparator />
        <DropdownMenuRadioItem value={CUT_TOOL} aria-label={CUT_TITLE} aria-keyshortcuts="C" disabled={!onCut || !canCut} onSelect={() => choose(() => onCut?.())}>
          <Scissors size={15} aria-hidden="true" /><span>{CUT_TITLE}</span><DropdownMenuShortcut>C</DropdownMenuShortcut>
        </DropdownMenuRadioItem>
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>;
}
