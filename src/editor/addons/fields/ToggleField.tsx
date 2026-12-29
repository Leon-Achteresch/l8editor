import { Switch } from "@/components/ui/switch";
import type { AddonFieldProps } from "../types/addons";

export function ToggleField({ field, value, disabled, onChange }: AddonFieldProps) {
  return <label className="studio-confirm addon-toggle">{field.label}<Switch aria-label={field.label} checked={value === true} disabled={disabled} onCheckedChange={onChange} /></label>;
}
