import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { HandoverContents } from "./HandoverContents";
import { HandoverNoteView } from "./HandoverNoteView";
import { HandoverProgress } from "./HandoverProgress";
import { useAcceptHandover } from "./hooks/use-accept-handover";
import { handedOverBy } from "./lib/handover-format";
import type { AcceptHandoverDialogProps } from "./types/handover";
import "./handover.css";

export function AcceptHandoverDialog(props: AcceptHandoverDialogProps) {
  const state = useAcceptHandover(props);
  const { details } = state;
  const origin = details && handedOverBy(details.note.from, details.createdAt);
  return <Dialog open onOpenChange={(next) => { if (!next && !state.pending) props.onClose(); }}>
    <DialogContent size="md" showCloseButton={!state.pending}>
      <DialogHeader>
        <DialogTitle>{details ? `„${details.name}“ annehmen` : "Übergabe annehmen"}</DialogTitle>
        <DialogDescription>{origin ? `Übergeben ${origin}` : "Übergebenes Projekt"}</DialogDescription>
      </DialogHeader>
      {state.step ? <HandoverProgress label="Wird entpackt …" step={state.step} onCancel={state.cancel} /> : <>
        {details ? <>
          <HandoverNoteView note={details.note} />
          <HandoverContents contents={details} />
          {details.newer && <p role="alert" className="studio-error">Mit einer neueren Version erstellt. Unbekannte Einstellungen können verloren gehen.</p>}
        </> : !state.error && <p role="status" className="studio-note">Paket wird geprüft …</p>}
        <DialogFooter>
          {state.error && <p role="alert" className="studio-error">{state.error}</p>}
          {state.project ? <>
            <p className="studio-note">Entpackt nach {state.project}</p>
            <Button type="button" disabled={state.pending} onClick={() => { void state.openAgain(); }}>Projekt öffnen</Button>
          </> : details && <Button type="button" autoFocus disabled={state.pending} onClick={() => { void state.accept(); }}>Zielordner wählen …</Button>}
        </DialogFooter>
      </>}
    </DialogContent>
  </Dialog>;
}
