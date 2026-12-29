import { useState } from "react";
import { Input } from "@/components/ui/input";
import { committedNumber } from "./lib/committed-number";
import type { NumberFieldProps } from "./types/controls";

export function NumberField({ label, value, min, max, step = 1, unit, emptyLabel, disabled, onChange }: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = emptyLabel && value === 0 ? "" : String(value);
  const commit = () => {
    if (draft === null) return;
    setDraft(null);
    const next = emptyLabel && !draft.trim() ? 0 : committedNumber(draft, { min, max, step });
    if (next !== null && next !== value) onChange(next);
  };
  return <span className="setting-number" data-optional={Boolean(emptyLabel)}>
    <Input type="number" aria-label={unit ? `${label} (${unit})` : label} min={min} max={max} step="any" placeholder={emptyLabel} value={draft ?? shown} disabled={disabled}
      onChange={(event) => setDraft(event.target.value)} onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") commit();
        if (event.key === "Escape" && draft !== null) { event.stopPropagation(); setDraft(null); }
      }} />
    {unit && <span aria-hidden="true">{unit}</span>}
  </span>;
}
