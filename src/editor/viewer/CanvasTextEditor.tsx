import { useCanvasTextDraft } from "./hooks/use-canvas-text-draft";
import { useEditorDraftCommit } from "../hooks/use-editor-draft-commit";
import { formatCommandShortcut } from "@/features/shell/lib/command-shortcut";
import { Button } from "@/components/ui/button";
import { MotionTextarea } from "@/components/interaction/MotionTextarea";
import type { CanvasTextEditorProps } from "./types/canvas";

export function CanvasTextEditor(props: CanvasTextEditorProps) {
  const { edit, busy, onCancel } = props;
  const { text, error, save, change } = useCanvasTextDraft(props);
  const formRef = useEditorDraftCommit(text !== edit.text || edit.layer === null, save);
  return <form ref={formRef} data-editor-draft className="canvas-text-editor" aria-label={edit.layer === null ? "Text erstellen" : "Text bearbeiten"}
    onPointerDown={(event) => event.stopPropagation()}
    onSubmit={(event) => { event.preventDefault(); void save(); }}
    onKeyDown={(event) => {
      if (event.key === "Escape") { event.stopPropagation(); event.preventDefault(); onCancel(); }
      if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) { event.stopPropagation(); event.preventDefault(); if (!busy && text.trim()) void save(); }
    }}>
    <label>Text<MotionTextarea aria-label="Text in der Vorschau" autoFocus value={text} disabled={busy} rows={3} onFocus={(event) => event.currentTarget.select()} onChange={(event) => change(event.target.value)} /></label>
    {error && <p role="alert">{error}</p>}
    <div><span>{formatCommandShortcut("Cmd+Enter")}</span><Button size="sm" variant="ghost" disabled={busy} onClick={onCancel}>Abbrechen</Button><Button size="sm" type="submit" variant="default" disabled={busy || !text.trim()}>Übernehmen</Button></div>
  </form>;
}
