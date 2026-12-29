import { editorErrorMessage } from "../lib/editor-error-message";
import { useShortcutDialog } from "./hooks/use-shortcut-dialog";
import { Input } from "@/components/ui/input";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MotionTextarea } from "@/components/interaction/MotionTextarea";
import type { ShortcutDialogProps } from "./types/shortcut-dialog";

export function ShortcutDialog({ binding, busy, execute, onClose, engineError }: ShortcutDialogProps) {
  const { value, setValue, error, failed, handleSubmit, isPath, isName, isTime, simple } =
    useShortcutDialog({ binding, execute, onClose });

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="shortcut-dialog" aria-describedby={undefined} onInteractOutside={(event) => event.preventDefault()}>
        <DialogHeader><DialogTitle>{binding.label.replace(/\s*(…|\.{3})$/, "")}</DialogTitle></DialogHeader>
        <form className="studio-form" onSubmit={handleSubmit}>
          <label className="studio-field">
            {isPath
              ? "Dateipfad"
              : isName
                ? "Name"
                : isTime
                  ? "Zeitcode / Frame"
                  : "Parameter (JSON)"}
            {simple ? (
              <Input
                autoFocus
                required
                value={value}
                onChange={(event) => setValue(event.target.value)}
              />
            ) : (
              <MotionTextarea
                autoFocus
                rows={5}
                value={value}
                placeholder="{}"
                onChange={(event) => setValue(event.target.value)}
              />
            )}
          </label>
          {(error || failed) && <p role="alert" className="studio-error">{error || (engineError ? editorErrorMessage(engineError, "Befehl konnte nicht ausgeführt werden.").summary : "Befehl konnte nicht ausgeführt werden. Bitte die Eingabe prüfen.")}</p>}
          <DialogFooter>
            <Button variant="outline" type="button" onClick={onClose}>
              Abbrechen
            </Button>
            <Button type="submit" variant="default" disabled={busy}>
              Ausführen
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
