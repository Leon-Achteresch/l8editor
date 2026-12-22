import { Input } from "@/components/ui/input";
import { useState } from "react";
import type { NumericVectorProps } from "./types/properties";

export function NumericVector({ name, value, resetKey = "", busy, onChange }: NumericVectorProps) {
  const source = JSON.stringify([resetKey, value]);
  const [previousSource, setPreviousSource] = useState(source);
  const [parts, setParts] = useState(() => value.map(String));
  if (previousSource !== source) {
    setPreviousSource(source);
    setParts(value.map(String));
  }
  const axes = value.length === 4 ? ["R", "G", "B", "A"] : ["X", "Y", "Z"];
  return <div className="numeric-vector">
    {parts.map((part, index) => <label key={index} title={axes[index]}><small>{axes[index]}</small><Input data-studio-control="field"
      aria-label={`${name} ${axes[index]}`} type="number" step="any" value={part} readOnly={busy}
      onChange={(event) => {
        const next = parts.map((current, axis) => axis === index ? event.target.value : current);
        setParts(next);
        // An unfinished number must not silently become zero or JSON null.
        onChange(next.some((number) => !number.trim() || !Number.isFinite(Number(number))) ? "invalid" : JSON.stringify(next.map(Number)));
      }} /></label>)}
  </div>;
}
