import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FALLBACK_COLOR, SWATCHES } from "../lib/swatches";
import type { AddonFieldProps } from "../types/addons";

export function ColorField({ field, value, disabled, onChange }: AddonFieldProps) {
  const chosen = typeof value === "string" ? value.toLowerCase() : FALLBACK_COLOR;
  return <div className="studio-field">
    <span aria-hidden="true">{field.label}</span>
    <div className="addon-colors" role="group" aria-label={field.label}>
      <Input type="color" aria-label={`${field.label} frei wählen`} value={chosen} disabled={disabled} onChange={(event) => onChange(event.target.value)} />
      {SWATCHES.map(({ color, name }) => <Button key={color} type="button" variant="ghost" size="icon-xs" className="addon-swatch" style={{ background: color }} aria-label={`${field.label} ${name}`} aria-pressed={chosen === color} disabled={disabled} onClick={() => onChange(color)} />)}
    </div>
  </div>;
}
