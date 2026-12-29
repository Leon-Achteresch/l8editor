import { useState } from "react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import type { StudioDeleteDialogProps } from "./types/studio-sidebar";

export function StudioDeleteDialog({ thread, onClose, onClosed, onDelete }: StudioDeleteDialogProps) {
  const [shown, setShown] = useState(thread);
  if (thread && thread !== shown) setShown(thread);
  return <AlertDialog open={thread !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
    <AlertDialogContent onCloseAutoFocus={(event) => { event.preventDefault(); onClosed(); }}>
      <AlertDialogHeader>
        <AlertDialogTitle>Chat löschen?</AlertDialogTitle>
        <AlertDialogDescription>„{shown?.title}“ und seine Versionen werden gelöscht. Projekt und Medien bleiben erhalten.</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Abbrechen</AlertDialogCancel>
        <AlertDialogAction variant="destructive" onClick={() => { if (thread) onDelete(thread.id); }}>Löschen</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
