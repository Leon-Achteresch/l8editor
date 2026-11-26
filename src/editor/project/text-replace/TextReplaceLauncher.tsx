import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle } from "@/components/ui/dialog";
import { TextReplaceForm } from "./TextReplaceForm";
import type { TextReplaceProps } from "./types/text-replace";
import "./text-replace.css";

export function TextReplaceLauncher(props: TextReplaceProps) {
  const scope=useMemo(() => JSON.stringify([props.generation, props.revision, props.comps]), [props.generation, props.revision, props.comps]);
  const [opened,setOpened]=useState<string|null>(null); const [applyingScope,setApplyingScope]=useState<string|null>(null);
  const [currentScope,setCurrentScope]=useState(scope);
  if(currentScope!==scope){setCurrentScope(scope);setOpened(null);setApplyingScope(null);}
  const applying=applyingScope===scope;
  return <>
    <Button className="text-replace-launcher" size="sm" variant="outline" disabled={props.busy || !props.comps.length} onClick={()=>setOpened(scope)}>Text finden …</Button>
    <Dialog open={opened===scope} onOpenChange={open=>{if(!open && !applying)setOpened(null);}}>
      <DialogContent className="text-replace-dialog" showCloseButton={!applying}>
        <DialogHeader><DialogTitle>Text finden und ersetzen</DialogTitle><DialogDescription>Kompositionen und Treffer bewusst wählen. Erst der bestätigte Gesamtplan ändert Text.</DialogDescription></DialogHeader>
        {opened===scope && <TextReplaceForm key={scope} {...props} onApplying={value=>setApplyingScope(current=>value?scope:current===scope?null:current)} onDone={()=>setOpened(null)} />}
      </DialogContent>
    </Dialog>
  </>;
}
