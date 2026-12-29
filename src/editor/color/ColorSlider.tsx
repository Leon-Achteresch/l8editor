import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import type { ColorSliderProps } from "./types/color";

export function ColorSlider({ control, value, animated, disabled, onChange }: ColorSliderProps) {
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const change = (text: string) => {
    const next = Number(text);
    if (text.trim() && Number.isFinite(next)) onChange(control.id, Math.max(control.min, Math.min(control.max, next)));
  };
  return <div className="color-slider">
    <label htmlFor={id}>{control.label}{animated && <span className="color-slider-animated" title="Animiert: Änderungen setzen einen Keyframe am Abspielkopf"><span className="sr-only"> animiert</span></span>}</label>
    <Input id={id} type="range" min={control.min} max={control.max} step={control.step} value={value} disabled={disabled} onChange={(event) => change(event.target.value)} onDoubleClick={() => onChange(control.id, control.initial)} />
    <Input type="number" aria-label={`${control.label} genau`} min={control.min} max={control.max} step={control.step} value={typed ?? Number(value.toFixed(2))} disabled={disabled} onChange={(event) => { setTyped(event.target.value); change(event.target.value); }} onBlur={() => setTyped(null)} />
  </div>;
}
