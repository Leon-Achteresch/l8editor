import { useState } from "react";
import { Input } from "@/components/ui/input";
import { displayedNumber } from "@/lib/displayed-number";
import type { RoundedNumberInputProps } from "@/types/rounded-number-input";

export function RoundedNumberInput({ value, onChange, onBlur, ...props }: RoundedNumberInputProps) {
  const [typing, setTyping] = useState(false);
  return <Input {...props} type="number" value={typing || value === "" ? value : displayedNumber(value)}
    onChange={(event) => { setTyping(true); onChange?.(event); }} onBlur={(event) => { setTyping(false); onBlur?.(event); }} />;
}
