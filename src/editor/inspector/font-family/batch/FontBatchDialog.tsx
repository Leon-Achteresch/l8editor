import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { readFontBatchPlan } from "./lib/font-batch";
import { FontBatchMapping } from "./FontBatchMapping";
import type { FontBatchDialogProps } from "./types/font-batch";
import "./font-batch.css";

export function FontBatchDialog(props: FontBatchDialogProps) {
  const [applying, setApplying] = useState(false);
  const targets = props.entries.map(({ comp, layer, prop }) => ({ comp, layer, prop }));
  const inspection = useQuery({ queryKey: ["font-batch", props.context.projectGeneration, props.context.revision, targets],
    queryFn: () => readFontBatchPlan(targets), enabled: Boolean(targets.length) && !props.context.busy,
    retry: false, gcTime: 0, refetchOnWindowFocus: false, placeholderData: undefined });
  return <Dialog open onOpenChange={open => { if (!open && !applying) props.onClose(); }}>
    <DialogContent size="md" showCloseButton={!applying}>
      <DialogHeader><DialogTitle>Schriften gemeinsam zuordnen</DialogTitle><DialogDescription>Nur gemerkte Textebenen. Basis und alle Text-Keyframes; übrige Formatierung bleibt erhalten.</DialogDescription></DialogHeader>
      {(!inspection.data || inspection.isFetching || inspection.isError) && <ul className="font-batch-targets" aria-label="Sammelauswahl">{props.entries.map(entry => <li key={`${entry.comp}:${entry.layer}`}><span>{entry.name}</span><Button size="sm" variant="ghost" disabled={props.context.busy || applying} aria-label={`${entry.name} entfernen`} onClick={() => props.remove(entry)}>Entfernen</Button></li>)}</ul>}
      {!targets.length && <p className="studio-note">Keine Textebenen gewählt.</p>}
      {inspection.isFetching && <p role="status" className="studio-note">Ziele und Fontinventar werden gelesen …</p>}
      {inspection.isError && <div role="alert" className="studio-error studio-actions"><p>{inspection.error.message}</p><Button size="sm" variant="outline" onClick={() => void inspection.refetch()}>Erneut prüfen</Button></div>}
      {inspection.data && !inspection.isFetching && !inspection.isError && <FontBatchMapping key={JSON.stringify([props.context.revision, targets, inspection.data])} plan={inspection.data} context={props.context} onDone={props.onClose} onApplying={setApplying} remove={props.remove} />}
    </DialogContent>
  </Dialog>;
}
