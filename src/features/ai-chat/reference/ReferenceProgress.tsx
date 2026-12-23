import { X } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Progress } from "@/components/ui/progress";
import type { ReferenceProgressProps } from "./types/reference-panel";

export function ReferenceProgress({ name, progress, onCancel }: ReferenceProgressProps) {
  const percent = Math.round(progress * 100);
  return <div className="ai-reference-row" role="status">
    <div className="ai-reference-title"><strong title={name}>{name}</strong><span>Wird auf deinem Gerät ausgewertet … {percent} %</span><Progress value={percent} aria-label="Auswertung" /></div>
    <IconButton icon={<X size={14} />} title="Auswertung abbrechen" tooltip="Auswertung abbrechen" tooltipSide="top" size="icon-sm" onClick={onCancel} />
  </div>;
}
