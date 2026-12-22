import { useState } from "react";
import { Button } from "@/components/ui/button";
import { LoopSetupDialog } from "./LoopSetupDialog";
import type { PropertyFieldProps } from "../../inspector/types/properties";
import "./loop-setup.css";

export function LoopSetup({property,context}:PropertyFieldProps) {
  const scope=JSON.stringify([context.projectGeneration,context.revision,context.comp,context.layer,context.selectedKeys,context.start,context.stretch,context.locked,property]);
  const [dialog,setDialog]=useState({scope,open:false});
  if(dialog.scope!==scope)setDialog({scope,open:false});
  const selection=context.selectedKeys ?? [];
  const supported=["transform/position","transform/scale","transform/rotation","transform/opacity"].includes(property.path);
  const chosen=selection.length>=2 && selection.every(k=>k.layer===context.layer && k.prop===property.uid);
  const disabled=context.busy || context.locked || !supported || !chosen || context.projectGeneration===undefined || context.revision===undefined;
  return <div className="loop-setup-entry">
    <Button size="sm" variant="outline" disabled={disabled} onClick={()=>setDialog({scope,open:true})}>Loop einrichten …</Button>
    {!supported ? <small className="studio-note">Nur numerische Transformwerte. Time Remap und andere Typen bleiben offen.</small> : !chosen && <small className="studio-note">Mindestens zwei zusammenhängende Keys dieser Property auswählen.</small>}
    {dialog.scope===scope && dialog.open && <LoopSetupDialog property={property} context={context} onClose={()=>setDialog(current=>current.scope===scope?{...current,open:false}:current)} />}
  </div>;
}
