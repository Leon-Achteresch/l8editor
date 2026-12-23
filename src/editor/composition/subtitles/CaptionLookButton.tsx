import { Button } from "@/components/ui/button";
import type { CaptionLookButtonProps } from "./types/caption-style";

export function CaptionLookButton({ look, selected, disabled, onSelect }: CaptionLookButtonProps) {
  return <Button type="button" variant="outline" className="choice-card caption-look" aria-pressed={selected} disabled={disabled} onClick={() => onSelect(look.id)}>
    <svg viewBox="0 0 120 44" aria-hidden="true" data-shadow={look.shadow}>
      <text x="60" y="30" textAnchor="middle" fill={look.fill} stroke={look.stroke} strokeWidth={look.strokeWidth} strokeLinejoin="round" paintOrder="stroke" style={{ textTransform: look.caps ? "uppercase" : undefined }}>Hallo</text>
    </svg>
    <span>{look.label}</span>
  </Button>;
}
