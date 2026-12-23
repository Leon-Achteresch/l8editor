import { MotionTextarea } from "@/components/interaction/MotionTextarea";
import { Input } from "@/components/ui/input";
import type { AddonFieldProps } from "../types/addons";

const TALL_ROWS = 4;

export function TextField({ field, value, disabled, onChange }: AddonFieldProps) {
  const text = typeof value === "string" ? value : "";
  const shared = { "aria-label": field.label, "aria-required": field.required, "aria-invalid": field.required && !text.trim(), maxLength: field.max, value: text, dir: "auto" as const };
  return <label className="studio-field" data-wide={field.required || field.kind === "longText" || undefined}>
    {field.label}
    {field.kind === "longText"
      ? <MotionTextarea {...shared} rows={TALL_ROWS} disabled={disabled} onChange={(event) => onChange(event.target.value)} />
      : <Input {...shared} disabled={disabled} onChange={(event) => onChange(event.target.value)} />}
    {field.hint && <small className="studio-note">{field.hint}</small>}
  </label>;
}
