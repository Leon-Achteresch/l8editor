import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { projectFileName } from "../overview/lib/recent-projects";
import type { RecoveryDialogProps } from "./types/editor-session";

export function RecoveryDialog({ recovery, busy, onRestore, onDismiss }: RecoveryDialogProps) {
  const when = new Date(recovery.savedAt).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" });
  return <Dialog open onOpenChange={(open) => { if (!open && !busy) onDismiss(); }}>
    <DialogContent showCloseButton={false}>
      <DialogHeader>
        <DialogTitle>Letzte Sicherung öffnen?</DialogTitle>
        <DialogDescription>l8editor wurde nicht normal beendet. „{projectFileName(recovery.project)}“ wurde zuletzt am {when} gesichert. Deine Projektdatei bleibt unverändert, bis du speicherst.</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button variant="outline" disabled={busy} onClick={onDismiss}>Nicht öffnen</Button>
        <Button autoFocus disabled={busy} onClick={onRestore}>Sicherung öffnen</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
