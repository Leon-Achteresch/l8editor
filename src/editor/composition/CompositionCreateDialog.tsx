import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CompositionSettingsFields } from "./CompositionSettingsFields";
import { useCompositionDialogFocus } from "./hooks/use-composition-dialog-focus";
import { useCompositionCreate } from "./hooks/use-composition-create";
import type { CompositionCreateDialogProps } from "./types/composition-create";
import "./composition-settings.css";

export function CompositionCreateDialog(props: CompositionCreateDialogProps) {
  const state = useCompositionCreate(props);
  const restoreFocus = useCompositionDialogFocus();
  const disabled = props.busy || state.pending;
  return <Dialog open onOpenChange={(open) => { if (!open && !state.pending) props.onClose(); }}>
    <DialogContent className="composition-create-dialog" showCloseButton={!state.pending} onCloseAutoFocus={restoreFocus}>
      <DialogHeader>
        <DialogTitle>Neue Komposition</DialogTitle>
        <DialogDescription>Ein weiterer Abschnitt in deinem aktuellen Projekt – mit eigener Timeline und eigenem Format.</DialogDescription>
      </DialogHeader>
      <form className="composition-settings-form" noValidate onSubmit={(event) => { event.preventDefault(); if (!disabled) void state.create(); }}>
        <CompositionSettingsFields {...state} busy={disabled} autoFocus />
        {state.error && <p role="alert" className="studio-error">{state.error}</p>}
        <DialogFooter>
          <Button variant="outline" disabled={state.pending} onClick={props.onClose}>Abbrechen</Button>
          <Button {...guideAnchor("comp.create")} type="submit" disabled={disabled}>{state.pending ? "Wird erstellt …" : "Komposition erstellen"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
