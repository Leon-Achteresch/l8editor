import { Input } from "@/components/ui/input";
import { useState } from "react";
import { flushSync } from "react-dom";
import { compactNumber } from "@/lib/compact-number";
import { displayedNumber } from "@/lib/displayed-number";
import type { NumericVectorProps } from "./types/properties";

const SHOWN_CHARACTERS: Record<number, number> = { 2: 8, 3: 5, 4: 4 };

export function NumericVector({ name, value, resetKey = "", busy, onChange }: NumericVectorProps) {
  const source = JSON.stringify([resetKey, value]);
  const [previousSource, setPreviousSource] = useState(source);
  const [parts, setParts] = useState(() => value.map((part) => String(displayedNumber(part))));
  const [focused, setFocused] = useState<number | null>(null);
  if (previousSource !== source) {
    setPreviousSource(source);
    setParts(value.map((part) => String(displayedNumber(part))));
  }
  const axes = value.length === 4 ? ["R", "G", "B", "A"] : ["X", "Y", "Z"];
  return <div className="numeric-vector">
    {parts.map((part, index) => <label key={index} title={`${axes[index]} ${part}`}><small>{axes[index]}</small><Input data-studio-control="field"
      aria-label={`${name} ${axes[index]}`} type="number" step="any" value={focused === index ? part : compactNumber(part, SHOWN_CHARACTERS[value.length] ?? part.length)} readOnly={busy}
      onFocus={(event) => { flushSync(() => setFocused(index)); event.currentTarget.select(); }} onBlur={() => setFocused(null)}
      onChange={(event) => {
        const next = parts.map((current, axis) => axis === index ? event.target.value : current);
        setParts(next);
        // An unfinished number must not silently become zero or JSON null.
        onChange(next.some((number) => !number.trim() || !Number.isFinite(Number(number))) ? "invalid" : JSON.stringify(next.map(Number)));
      }} /></label>)}
  </div>;
}
