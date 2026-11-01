import { useState } from "react";
import { Button } from "@/components/ui/button";
import { MotionTextarea } from "@/components/interaction/MotionTextarea";
import type { CanvasTextEditorProps } from "./types/canvas";

export function CanvasTextEditor({ edit, busy, onSave, onPreview, onCancel }: CanvasTextEditorProps) {
  const [text, setText] = useState(edit.text);
  return <form className="canvas-text-editor" aria-label={edit.layer === null ? "Text erstellen" : "Text bearbeiten"}
    onPointerDown={(event) => event.stopPropagation()}
    onSubmit={(event) => { event.preventDefault(); void onSave(text); }}
    onKeyDown={(event) => {
      event.stopPropagation();
      if (event.key === "Escape") { event.preventDefault(); onCancel(); }
      if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) { event.preventDefault(); if (!busy && text.trim()) void onSave(text); }
    }}>
    <label>Text<MotionTextarea aria-label="Text in der Vorschau" autoFocus value={text} disabled={busy} rows={3} onFocus={(event) => event.currentTarget.select()} onChange={(event) => { setText(event.target.value); onPreview(event.target.value); }} /></label>
    <div><span>⌘ / Ctrl + Enter</span><Button size="sm" variant="ghost" disabled={busy} onClick={onCancel}>Abbrechen</Button><Button size="sm" type="submit" variant="default" disabled={busy || !text.trim()}>Übernehmen</Button></div>
  </form>;
}
