import { useState } from "react";
import { DeliveryProfileLibrary } from "./DeliveryProfileLibrary";
import type { DeliveryProfilesProps } from "./types/delivery-profiles";

export function DeliveryProfiles(props:DeliveryProfilesProps){
  const [open,setOpen]=useState(false);
  return <details onToggle={event=>setOpen(event.currentTarget.open)}><summary>Lokale Lieferprofile</summary>
    {!props.target&&<p>Genau einen Renderauftrag auswählen.</p>}
    {open&&props.target&&<DeliveryProfileLibrary key={`${props.revision}:${props.target.id}:${props.target.name}`} {...props} target={props.target}/>}
  </details>;
}
