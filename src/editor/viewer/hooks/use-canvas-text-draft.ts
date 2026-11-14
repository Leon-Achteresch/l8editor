import { errorMessage } from "@/lib/error-message";
import { useRef, useState } from "react";
import type { CanvasTextEditorProps } from "../types/canvas";

export function useCanvasTextDraft({ edit, busy, onSave, onPreview }: CanvasTextEditorProps) {
  const [text, setText] = useState(edit.text);
  const [error, setError] = useState<string | null>(null);
  const saving = useRef(false);
  async function save() {
    if (!text.trim()) { setError("Text eingeben oder die Bearbeitung abbrechen."); return false; }
    if (busy || saving.current) return false;
    saving.current = true; setError(null);
    try {
      const saved = await onSave(text);
      if (!saved) setError("Text konnte nicht übernommen werden.");
      return saved;
    } catch (cause) {
      setError(errorMessage(cause, "Text konnte nicht übernommen werden."));
      return false;
    } finally { saving.current = false; }
  }
  const change = (value: string) => { setText(value); setError(null); onPreview(value); };
  return { text, error, save, change };
}
