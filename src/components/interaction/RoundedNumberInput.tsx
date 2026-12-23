import { useState } from "react";
import { flushSync } from "react-dom";
import { Input } from "@/components/ui/input";
import { displayedNumber } from "@/lib/displayed-number";
import type { RoundedNumberInputProps } from "@/types/rounded-number-input";

export function RoundedNumberInput({ value, onFocus, onBlur, ...props }: RoundedNumberInputProps) {
  const [focused, setFocused] = useState(false);
  return <Input {...props} type="number" value={focused || value === "" ? value : displayedNumber(value)}
    onFocus={(event) => { flushSync(() => setFocused(true)); event.currentTarget.select(); onFocus?.(event); }} onBlur={(event) => { setFocused(false); onBlur?.(event); }} />;
}
