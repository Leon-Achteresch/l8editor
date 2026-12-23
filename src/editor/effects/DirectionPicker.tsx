import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { SharedTooltipProvider } from "@/components/interaction/SharedTooltipProvider";
import { DIRECTION_LABELS } from "./lib/motion-options";
import type { DirectionPickerProps } from "./types/motion-preset";

const TOWARDS = { left: ArrowLeft, right: ArrowRight, up: ArrowUp, down: ArrowDown };
const COMING_FROM = { left: ArrowRight, right: ArrowLeft, up: ArrowDown, down: ArrowUp };

export function DirectionPicker({ directions, value, entering, onChange }: DirectionPickerProps) {
  const icons = entering ? COMING_FROM : TOWARDS;
  return <SharedTooltipProvider><div className="motion-directions" data-studio-control="segmented" role="group" aria-label="Richtung">
    {directions.map((direction) => {
      const Icon = icons[direction];
      const title = `${entering ? "Von" : "Nach"} ${DIRECTION_LABELS[direction]}`;
      return <IconButton key={direction} icon={<Icon size={13} />} title={title} tooltip={title} size="icon-xs" aria-pressed={direction === value} onClick={() => onChange(direction)} />;
    })}
  </div></SharedTooltipProvider>;
}
