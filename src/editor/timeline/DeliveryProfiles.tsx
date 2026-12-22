import { useState } from "react";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { DeliveryProfileLibrary } from "./DeliveryProfileLibrary";
import type { DeliveryProfilesProps } from "./types/delivery-profiles";

export function DeliveryProfiles(props:DeliveryProfilesProps){
  const [open,setOpen]=useState(false);
  return <MotionDisclosure lazy className="render-queue-disclosure" title="Lokale Lieferprofile" onOpenChange={setOpen}>
    {props.target?<DeliveryProfileLibrary key={`${props.revision}:${props.target.id}:${props.target.name}`} {...props} target={props.target} disabled={props.disabled||!open}/>
      :<p className="studio-note">Genau einen Renderauftrag auswählen.</p>}
  </MotionDisclosure>;
}
