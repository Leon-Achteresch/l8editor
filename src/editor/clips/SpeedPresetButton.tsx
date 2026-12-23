import { Button } from "@/components/ui/button";
import { SpeedCurve } from "./SpeedCurve";
import type { SpeedPresetButtonProps } from "./types/clip-tools";

export function SpeedPresetButton({ preset, selected, disabled, onSelect }: SpeedPresetButtonProps) {
  return <Button type="button" variant="outline" className="choice-card speed-preset" aria-pressed={selected} disabled={disabled} onClick={() => onSelect(preset.id)}>
    <SpeedCurve points={preset.points} /><span>{preset.label}</span>
  </Button>;
}
