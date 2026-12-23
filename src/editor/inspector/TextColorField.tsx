import { useEffect, useEffectEvent, useRef } from "react";
import { Input } from "@/components/ui/input";
import { gradientColorFromHex, gradientColorHex } from "./lib/gradient";
import type { TextColorFieldProps } from "./types/text-style-fields";

export function TextColorField({ name, fill, busy, onChange }: TextColorFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const hex = gradientColorHex([fill[0], fill[1], fill[2], 1]);
  const choose = useEffectEvent((next: string) => {
    if (next !== hex) onChange({ fill: [...gradientColorFromHex(next), fill[3] ?? 1], apply_fill: true });
  });
  useEffect(() => {
    const element = input.current;
    if (!element) return;
    const chosen = () => choose(element.value);
    element.addEventListener("change", chosen);
    return () => element.removeEventListener("change", chosen);
  }, []);
  return <label>Farbe<Input key={hex} ref={input} type="color" aria-label={`${name} Farbe`} disabled={busy} defaultValue={hex} /></label>;
}
