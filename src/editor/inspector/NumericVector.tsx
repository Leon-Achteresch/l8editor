import { Input } from "@/components/ui/input";
import { useState } from "react";
import { displayedNumber } from "./lib/displayed-number";
import type { NumericVectorProps } from "./types/properties";

export function NumericVector({ name, value, resetKey = "", busy, onChange }: NumericVectorProps) {
  const source = JSON.stringify([resetKey, value]);
  const [previousSource, setPreviousSource] = useState(source);
  const [parts, setParts] = useState(() => value.map((part) => String(displayedNumber(part))));
  if (previousSource !== source) {
    setPreviousSource(source);
    setParts(value.map((part) => String(displayedNumber(part))));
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
