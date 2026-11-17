import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { DeliveryProfileApplyProps } from "./types/delivery-profiles";

export function DeliveryProfileApply({inspection,onApply}:DeliveryProfileApplyProps){
  const [confirmed,setConfirmed]=useState(false);
  return <div className="delivery-profile-apply"><label><Input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/>Zusätzliche Ausgaben an diesen Auftrag anhängen</label>
    <Button variant="secondary" size="sm" disabled={!confirmed} onClick={()=>{if(confirmed)onApply();}}>Formatset anhängen ({inspection.profile.modules.length})</Button>
  </div>;
}
