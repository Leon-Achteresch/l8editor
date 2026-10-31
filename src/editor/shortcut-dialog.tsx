import { useEffect, useRef, useState } from "react";
import { MotionButton } from "@/components/interaction/MotionButton";
import { MotionInput } from "@/components/interaction/MotionInput";
import { MotionTextarea } from "@/components/interaction/MotionTextarea";
import { parseParams } from "./lib/engine";
import type { ShortcutDialogProps } from "./types/shortcut-dialog";

export function ShortcutDialog({ binding, busy, execute, onClose }: ShortcutDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const isPath = binding.command.startsWith("file.");
  const isName = binding.command === "layer.rename";
  const isTime = binding.command === "time.set";
  const simple = isPath || isName || isTime;
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="shortcut-dialog" onCancel={onClose} onClose={onClose} aria-labelledby="shortcut-dialog-title">
    <form onSubmit={async (event) => {
      event.preventDefault();
      setError("");
      try {
        const params = isPath ? binding.command === "file.import" ? { paths: [value], addToComp: true } : { path: value } : isName ? { name: value } : isTime ? { timecode: value } : parseParams(value || "{}");
        if (await execute(binding.command, { ...binding.params, ...params })) onClose();
      } catch (cause) { setError(String(cause)); }
    }}>
      <h2 id="shortcut-dialog-title">{binding.label}</h2>
      <label>{isPath ? "Dateipfad" : isName ? "Name" : isTime ? "Zeitcode / Frame" : "Parameter (JSON)"}
        {simple ? <MotionInput autoFocus required value={value} onChange={(event) => setValue(event.target.value)} /> : <MotionTextarea autoFocus rows={5} value={value} placeholder="{}" onChange={(event) => setValue(event.target.value)} />}
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="button-row"><MotionButton type="button" onClick={onClose}>Abbrechen</MotionButton><MotionButton type="submit" variant="primary" disabled={busy}>Ausführen</MotionButton></div>
    </form>
  </dialog>;
}
