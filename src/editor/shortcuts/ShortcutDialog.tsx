import { editorErrorMessage } from "../lib/editor-error-message";
import { useShortcutDialog } from "./hooks/use-shortcut-dialog";
import { Input } from "@/components/ui/input";

import { Button } from "@/components/ui/button";
import { MotionTextarea } from "@/components/interaction/MotionTextarea";
import type { ShortcutDialogProps } from "./types/shortcut-dialog";

export function ShortcutDialog({ binding, busy, execute, onClose, engineError }: ShortcutDialogProps) {
  const { dialog, value, setValue, error, failed, handleSubmit, isPath, isName, isTime, simple } =
    useShortcutDialog({ binding, execute, onClose });

  return (
    <dialog
      ref={dialog}
      className="shortcut-dialog"
      onCancel={onClose}
      onClose={onClose}
      aria-labelledby="shortcut-dialog-title"
    >
      <form onSubmit={handleSubmit}>
        <h2 id="shortcut-dialog-title">{binding.label}</h2>
        <label>
          {isPath
            ? "Dateipfad"
            : isName
              ? "Name"
              : isTime
                ? "Zeitcode / Frame"
                : "Parameter (JSON)"}
          {simple ? (
            <Input
              data-studio-control="field"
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
        {(error || failed) && <p role="alert">{error || (engineError ? editorErrorMessage(engineError).summary : "Befehl konnte nicht ausgeführt werden. Bitte die Eingabe prüfen.")}</p>}
        <div className="button-row">
          <Button variant="secondary" type="button" onClick={onClose}>
            Abbrechen
          </Button>
          <Button type="submit" variant="default" disabled={busy}>
            Ausführen
          </Button>
        </div>
      </form>
    </dialog>
  );
}
