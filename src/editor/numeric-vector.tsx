import { MotionInput } from "@/components/interaction/MotionInput";
import { useState } from "react";
import type { NumericVectorProps } from "./types/properties";

export function NumericVector({ name, value, busy, onChange }: NumericVectorProps) {
  const [parts, setParts] = useState(() => value.map(String));
  const axes = value.length === 4 ? ["R", "G", "B", "A"] : ["X", "Y", "Z"];
  return <div className="numeric-vector">
    {parts.map((part, index) => <label key={index}><small>{axes[index]}</small><MotionInput
      aria-label={`${name} ${axes[index]}`} type="number" step="any" value={part} disabled={busy}
      onChange={(event) => {
        const next = parts.map((current, axis) => axis === index ? event.target.value : current);
        setParts(next);
        // An unfinished number must not silently become zero or JSON null.
        onChange(next.some((number) => !number.trim() || !Number.isFinite(Number(number))) ? "invalid" : JSON.stringify(next.map(Number)));
      }} /></label>)}
  </div>;
}
