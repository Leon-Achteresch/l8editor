import { X } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import type { ReferenceErrorProps } from "./types/reference-panel";

export function ReferenceError({ message, onChoose, onClose }: ReferenceErrorProps) {
  return <div className="ai-reference-row" role="alert">
    <span className="ai-reference-error">{message}</span>
    <Button size="sm" variant="secondary" onClick={onChoose}>Andere Datei</Button>
    <IconButton icon={<X size={14} />} title="Meldung schließen" tooltip="Meldung schließen" tooltipSide="top" size="icon-sm" onClick={onClose} />
  </div>;
}
