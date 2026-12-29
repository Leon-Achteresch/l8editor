import { X } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Input } from "@/components/ui/input";
import { AddonNumberInput } from "./AddonNumberInput";
import type { AddonListRowProps } from "../types/addons";

export function AddonListRow({ field, row, position, removable, disabled, onChange, onRemove }: AddonListRowProps) {
  const name = `${field.itemLabel ?? "Eintrag"} ${position + 1}`;
  return <li className="addon-list-row">
    {field.columns.map((column) => {
      const label = `${name}: ${column.label}`;
      const value = row[column.id];
      const change = (next: unknown) => onChange({ ...row, [column.id]: next });
      if (column.kind === "choice") return <span key={column.id} className="addon-list-short"><StudioSelect aria-label={label} value={String(value)} disabled={disabled} options={column.choices.map(([id, text]) => ({ value: id, label: text }))} onValueChange={change} /></span>;
      if (column.kind === "number") return <AddonNumberInput key={column.id} className="addon-list-short" field={column} label={label} value={value} disabled={disabled} onChange={change} />;
      return <Input key={column.id} aria-label={label} placeholder={column.label} dir="auto" maxLength={column.max} value={typeof value === "string" ? value : ""} disabled={disabled} onChange={(event) => change(event.target.value)} />;
    })}
    <IconButton icon={<X />} title={`${name} entfernen`} tooltip={`${name} entfernen`} size="icon-sm" disabled={disabled || !removable} onClick={onRemove} />
  </li>;
}
