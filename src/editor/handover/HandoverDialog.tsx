import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { HandoverContents } from "./HandoverContents";
import { HandoverNoteFields } from "./HandoverNoteFields";
import { HandoverProgress } from "./HandoverProgress";
import { useHandover } from "./hooks/use-handover";
import { formatBytes } from "./lib/handover-format";
import type { HandoverDialogProps } from "./types/handover";
import "./handover.css";

export function HandoverDialog({ open, onOpenChange }: HandoverDialogProps) {
  const state = useHandover(open);
  return <Dialog open={open} onOpenChange={(next) => { if (!state.pending) onOpenChange(next); }}>
    <DialogContent size="md" showCloseButton={!state.pending}>
      <DialogHeader>
        <DialogTitle>Projekt übergeben</DialogTitle>
        <DialogDescription>{state.saved ? "Gib diese Datei weiter. Öffnen genügt, um weiterzuarbeiten." : "Eine Datei mit Projekt, Medien und Notiz."}</DialogDescription>
      </DialogHeader>
      {state.saved ? <>
        <p className="handover-saved" role="status"><strong>{state.saved.path}</strong><span>{formatBytes(state.saved.bytes)}</span></p>
        <DialogFooter><Button type="button" autoFocus onClick={() => onOpenChange(false)}>Fertig</Button></DialogFooter>
      </> : state.step ? <HandoverProgress label="Wird gepackt …" step={state.step} onCancel={state.cancel} />
        : <form className="studio-form" onSubmit={(event) => { event.preventDefault(); void state.start(); }}>
          {state.overview ? <HandoverContents contents={state.overview} unused={state.overview.unused} /> : state.loading && <p role="status" className="studio-note">Dateien werden geprüft …</p>}
          {state.overview?.personal && <p role="alert" className="studio-error">Ein Text, Kommentar oder Ausdruck im Projekt enthält noch einen persönlichen Ordnerpfad.</p>}
          <label className="studio-confirm"><Checkbox checked={state.usedOnly} disabled={state.pending} onCheckedChange={(checked) => state.setUsedOnly(checked === true)} />Nur benutzte Medien</label>
          <fieldset className="studio-fields" disabled={state.pending}><HandoverNoteFields note={state.note} onChange={state.setNote} /></fieldset>
          <DialogFooter>
            {state.error && <p role="alert" className="studio-error">{state.error}</p>}
            <Button type="submit" disabled={state.pending || state.loading || !state.overview}>Speichern …</Button>
          </DialogFooter>
        </form>}
    </DialogContent>
  </Dialog>;
}
