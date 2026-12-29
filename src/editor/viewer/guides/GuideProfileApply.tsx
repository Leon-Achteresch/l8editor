import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { GuideProfileApplyProps } from "./types/guide-profiles";

export function GuideProfileApply({ count, disabled, onApply }: GuideProfileApplyProps) {
  const [confirmed, setConfirmed] = useState(false);
  return <div className="studio-form">
    <label className="studio-confirm"><Checkbox checked={confirmed} disabled={disabled} onCheckedChange={value => setConfirmed(value === true)} />Hilfslinien an diese Komposition anhängen</label>
    <Button size="sm" disabled={disabled || !confirmed} onClick={onApply}>Hilfslinien ergänzen ({count})</Button>
  </div>;
}
