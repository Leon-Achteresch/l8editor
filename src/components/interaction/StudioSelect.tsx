import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { StudioSelectProps } from "./types/studio-select";

// Prefix every value so an explicit “none” choice can use the empty string.
const OPTION_PREFIX = "option:";

export function StudioSelect({ options, value, disabled, onValueChange, "aria-label": label }: StudioSelectProps) {
  return <Select value={`${OPTION_PREFIX}${value}`} disabled={disabled} onValueChange={(next) => onValueChange(next.slice(OPTION_PREFIX.length))}>
    <SelectTrigger aria-label={label} data-studio-control="field" size="sm"><SelectValue /></SelectTrigger>
    <SelectContent>
      {options.map((option) => {
        const optionValue = String(option.value);
        return <SelectItem key={optionValue} value={`${OPTION_PREFIX}${optionValue}`} disabled={option.disabled}>{option.label}</SelectItem>;
      })}
    </SelectContent>
  </Select>;
}
