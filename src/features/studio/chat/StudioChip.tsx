import { X } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import type { StudioChipProps } from "./types/studio-chat-props";

export function StudioChip({ icon, children, detail, onRemove }: StudioChipProps) {
  return <span className="studio-chip" title={detail ?? children}>
    {icon}
    <span className="studio-chip-name">{children}</span>
    {onRemove && <IconButton icon={<X size={11} />} title={`${children} entfernen`} tooltip="Entfernen" tooltipSide="top" size="icon-xs" onClick={onRemove} />}
  </span>;
}
