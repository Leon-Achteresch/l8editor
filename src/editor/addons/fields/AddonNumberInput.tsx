import { useState } from "react";
import { Input } from "@/components/ui/input";
import { clampNumber, isWithin } from "../lib/addon-fields";
import type { AddonNumberInputProps } from "../types/addons";

export function AddonNumberInput({ field, label, value, className, disabled, onChange }: AddonNumberInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const finish = () => {
    const number = Number(draft);
    if (draft?.trim() && Number.isFinite(number) && !isWithin(field, number)) onChange(clampNumber(field, number));
    setDraft(null);
  };
  return <Input className={className} type="number" aria-label={label} title={label} min={field.min} max={field.max} step="any" value={draft ?? (typeof value === "number" ? String(value) : "")} disabled={disabled}
    onChange={(event) => {
      setDraft(event.target.value);
      if (isWithin(field, event.target.valueAsNumber)) onChange(event.target.valueAsNumber);
    }} onBlur={finish} />;
}
