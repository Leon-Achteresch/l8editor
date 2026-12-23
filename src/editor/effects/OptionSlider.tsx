import { useId } from "react";
import { Input } from "@/components/ui/input";
import type { OptionSliderProps } from "./types/motion-preset";

export function OptionSlider({ label, value, min, max, step, format, onChange }: OptionSliderProps) {
  const id = useId();
  return <div className="motion-option">
    <label htmlFor={id}>{label}</label>
    <Input id={id} data-studio-control="field" type="range" min={min} max={max} step={step} value={value} aria-valuetext={format(value)}
      onChange={(event) => onChange(Number(event.target.value))} />
    <span className="motion-option-value" aria-hidden="true">{format(value)}</span>
  </div>;
}
