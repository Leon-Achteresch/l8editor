import { useMemo, useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { StudioSelectProps } from "./types/studio-select";

// Prefix every value so an explicit “none” choice can use the empty string.
const OPTION_PREFIX = "option:";

export function StudioSelect({ options, value, disabled, onValueChange, "aria-label": label }: StudioSelectProps) {
  const [focused, setFocused] = useState(false);
  const [open, setOpen] = useState(false);
  const deferred = "load" in options;
  const active = focused || open;
  // Radix uses mounted items for typeahead even when the focused trigger is closed.
  const items = useMemo(() => {
    if (!("load" in options)) return options;
    return active ? options.load() : [];
  }, [options, active]);
  // These controlled fields have no native form name. Disable the actual
  // trigger rather than Radix's hidden form proxy: toggling that select also
  // invalidates every option's :disabled styles in WebKit during editor updates.
  return <Select value={`${OPTION_PREFIX}${value}`} onOpenChange={deferred ? setOpen : undefined} onValueChange={(next) => { if (!disabled) onValueChange(next.slice(OPTION_PREFIX.length)); }}>
    <SelectTrigger disabled={disabled} aria-label={label} data-studio-control="field" size="sm"
      onFocus={deferred ? () => setFocused(true) : undefined} onBlur={deferred ? () => setFocused(false) : undefined}>
      <SelectValue>{deferred ? options.currentLabel : undefined}</SelectValue>
    </SelectTrigger>
    <SelectContent>
      {items.map((option) => {
        const optionValue = String(option.value);
        return <SelectItem key={optionValue} value={`${OPTION_PREFIX}${optionValue}`} disabled={option.disabled}>{option.label}</SelectItem>;
      })}
    </SelectContent>
  </Select>;
}
