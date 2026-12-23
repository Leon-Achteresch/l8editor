import { useId } from "react";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { SelectionIndicator } from "@/components/motion/selection-indicator";
import { Button } from "@/components/ui/button";
import type { AddonFieldProps } from "../types/addons";

const SEGMENTS = 3;
const FORMAT = "format";

export function ChoiceField({ field, value, disabled, onChange }: AddonFieldProps) {
  const indicator = useId();
  const chosen = typeof value === "string" ? value : "";
  const segmented = field.choices.length <= SEGMENTS || field.id === FORMAT;
  if (!segmented) return <label className="studio-field">{field.label}
    <StudioSelect aria-label={field.label} value={chosen} disabled={disabled} options={field.choices.map(([id, label]) => ({ value: id, label }))} onValueChange={onChange} />
  </label>;
  return <div className="studio-field" data-wide>
    <span aria-hidden="true">{field.label}</span>
    <div className="addon-segments" data-studio-control="segmented" role="group" aria-label={field.label}>
      {field.choices.map(([id, label]) => <Button key={id} type="button" size="sm" variant="ghost" aria-pressed={chosen === id} disabled={disabled} onClick={() => onChange(id)}>
        {chosen === id && <SelectionIndicator layoutId={indicator} />}{label}
      </Button>)}
    </div>
  </div>;
}
