import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { GuideProfileApplyProps } from "./types/guide-profiles";

export function GuideProfileApply({ count, disabled, onApply }: GuideProfileApplyProps) {
  const [confirmed, setConfirmed] = useState(false);
  return <div className="guide-profile-apply">
    <label className="studio-confirm"><Checkbox checked={confirmed} disabled={disabled} onCheckedChange={value => setConfirmed(value === true)} />Guides an diese Komposition anhängen</label>
    <Button size="sm" disabled={disabled || !confirmed} onClick={onApply}>Guides ergänzen ({count})</Button>
  </div>;
}
