import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { MotionPreview } from "./MotionPreview";
import type { MotionPresetCardProps } from "./types/motion-preset";

export function MotionPresetCard({ preset, name, options, selected, disabled, onSelect, onApply }: MotionPresetCardProps) {
  const [active, setActive] = useState(false);
  return <Button variant={selected ? "secondary" : "ghost"} className="motion-preset-card" {...guideAnchor(`motion.${preset}`)} aria-pressed={selected} disabled={disabled}
    onClick={onSelect} onDoubleClick={onApply} onPointerEnter={() => setActive(true)} onPointerLeave={() => setActive(false)} onFocus={() => setActive(true)} onBlur={() => setActive(false)}>
    <MotionPreview preset={preset} options={options} playing={active} />
    <span>{name}</span>
  </Button>;
}
