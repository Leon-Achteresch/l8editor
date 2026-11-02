import { MousePointer2, SeparatorVertical } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { SelectionIndicator } from "@/components/motion/selection-indicator";
import type { TimelineToolsProps } from "./types/tools";

export function TimelineTools({ cutMode, disabled, pending, error, onSelect, onCut }: TimelineToolsProps) {
  const indicatorId = useId();
  return <div className="timeline-edit-tools">
    <div className="timeline-tool-switch" role="group" aria-label="Timeline-Werkzeug">
      <Button size="sm" variant={cutMode ? "ghost" : "secondary"} disabled={disabled} aria-label="Auswahl" aria-keyshortcuts="V" aria-pressed={!cutMode} onClick={onSelect}>
        {!cutMode && <SelectionIndicator layoutId={indicatorId} className="timeline-tool-indicator" />}
        <MousePointer2 size={13} aria-hidden="true" /><span>Auswahl</span><kbd>V</kbd>
      </Button>
      <Button size="sm" variant={cutMode ? "secondary" : "ghost"} disabled={disabled} aria-label="Schneiden" aria-keyshortcuts="C" aria-pressed={cutMode} onClick={onCut}>
        {cutMode && <SelectionIndicator layoutId={indicatorId} className="timeline-tool-indicator" />}
        <SeparatorVertical size={13} aria-hidden="true" /><span>Schneiden</span><kbd>C</kbd>
      </Button>
    </div>
    <span className="timeline-tool-hint" role="status">{pending ? "Schnitt wird gesetzt …" : cutMode ? <>Klicken zum Schneiden <kbd>Esc</kbd> beenden</> : ""}</span>
    {error && <span className="timeline-cut-error" role="alert">{error}</span>}
  </div>;
}
