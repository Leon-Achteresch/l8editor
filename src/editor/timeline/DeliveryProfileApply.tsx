import { Checkbox } from "@/components/ui/checkbox";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { DeliveryProfileApplyProps } from "./types/delivery-profiles";

export function DeliveryProfileApply({inspection,onApply}:DeliveryProfileApplyProps){
  const [confirmed,setConfirmed]=useState(false);
  return <div className="delivery-profile-apply"><label className="studio-confirm"><Checkbox checked={confirmed} onCheckedChange={value=>setConfirmed(value===true)}/>Zusätzliche Ausgaben an diesen Auftrag anhängen</label>
    <Button variant="secondary" size="sm" disabled={!confirmed} onClick={()=>{if(confirmed)onApply();}}>Formatset anhängen ({inspection.profile.modules.length})</Button>
  </div>;
}
