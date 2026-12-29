import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle } from "@/components/ui/dialog";
import { LoopSetupForm } from "./LoopSetupForm";
import { readLoopSource } from "./lib/loop-setup";
import { requireSavedPropertyDrafts } from "./lib/pending-property-draft";
import type { LoopSetupDialogProps } from "./types/loop-setup";

export function LoopSetupDialog(props:LoopSetupDialogProps) {
  const [applying,setApplying]=useState(false);
  const target={comp:props.context.comp,layer:props.context.layer,prop:props.property.uid};
  const times=props.context.selectedKeys?.filter(k=>k.layer===target.layer && k.prop===target.prop).map(k=>k.time) ?? [];
  const inspection=useQuery({queryKey:["key-loop-source",props.context.projectGeneration,props.context.revision,target,times],queryFn:()=>{requireSavedPropertyDrafts();return readLoopSource(target,times);},retry:false,gcTime:0,refetchOnWindowFocus:false,enabled:!props.context.busy});
  return <Dialog open onOpenChange={open=>{if(!open && !applying)props.onClose();}}>
    <DialogContent size="md" showCloseButton={!applying}>
      <DialogHeader><DialogTitle>Loop einrichten</DialogTitle><DialogDescription>Gewählten Keyframe-Bereich mit Periode und Zeitversatz wiederholen. Erst die separate Bestätigung setzt die Expression.</DialogDescription></DialogHeader>
      {inspection.isFetching && <p role="status" className="studio-note">Keyframe-Bereich und Originaldaten werden gelesen …</p>}
      {inspection.isError && <div role="alert" className="studio-error studio-actions"><p>{inspection.error.message}</p><Button size="sm" variant="outline" disabled={props.context.busy} onClick={()=>void inspection.refetch()}>Erneut prüfen</Button></div>}
      {inspection.data && !inspection.isFetching && !inspection.isError && <LoopSetupForm key={JSON.stringify(inspection.data)} {...props} source={inspection.data} onApplying={setApplying} />}
    </DialogContent>
  </Dialog>;
}
