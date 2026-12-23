import { Input } from "@/components/ui/input";
import { AddonNumberInput } from "./AddonNumberInput";
import { formatNumber } from "../lib/addon-fields";
import type { AddonFieldProps } from "../types/addons";

export function NumberField({ field, value, disabled, onChange }: AddonFieldProps) {
  const number = typeof value === "number" ? value : 0;
  const unit = field.unit ? `${field.label} in ${field.unit}` : `${field.label} als Zahl`;
  return <div className="studio-field">
    <div className="addon-number"><span aria-hidden="true">{field.label}</span><AddonNumberInput field={field} label={unit} value={value} disabled={disabled} onChange={onChange} />{field.unit && <span aria-hidden="true">{field.unit}</span>}</div>
    <Input type="range" data-studio-control="field" aria-label={field.label} aria-valuetext={formatNumber(number, field.unit)} min={field.min} max={field.max} step={field.step} value={number} disabled={disabled}
      onChange={(event) => onChange(Number(event.target.value))} />
    {field.hint && <small className="studio-note">{field.hint}</small>}
  </div>;
}
