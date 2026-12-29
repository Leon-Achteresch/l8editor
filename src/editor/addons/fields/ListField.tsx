import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AddonListRow } from "./AddonListRow";
import { nextRow } from "../lib/addon-fields";
import type { AddonRow } from "../types/addon-catalog";
import type { AddonFieldProps } from "../types/addons";

export function ListField({ field, value, disabled, onChange }: AddonFieldProps) {
  const rows: AddonRow[] = Array.isArray(value) ? value : [];
  const full = rows.length >= (field.maxItems ?? Infinity);
  const replace = (position: number, row: AddonRow) => onChange(rows.map((current, index) => index === position ? row : current));
  return <div className="studio-field" data-wide>
    <span aria-hidden="true">{field.label}</span>
    <ul className="addon-list" aria-label={field.label}>
      {rows.map((row, position) => <AddonListRow key={position} field={field} row={row} position={position} removable={rows.length > (field.minItems ?? 1)} disabled={disabled}
        onChange={(next) => replace(position, next)} onRemove={() => onChange(rows.filter((_, index) => index !== position))} />)}
    </ul>
    <Button type="button" variant="ghost" size="sm" className="addon-list-add" disabled={disabled || full} onClick={() => onChange([...rows, nextRow(field, rows)])}><Plus size={14} aria-hidden="true" />{field.itemLabel ?? "Eintrag"}</Button>
  </div>;
}
