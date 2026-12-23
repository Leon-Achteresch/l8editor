import { Copy, Download } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import type { FeedbackSectionProps } from "./types/feedback-form";

export function FeedbackActions({ form: { task, pending, cliReady, send, copyText, save, discard } }: FeedbackSectionProps) {
  const waiting = task !== null || pending;
  return <footer className="feedback-actions">
    <Button type="submit" size="sm" disabled={waiting}>{task === "open" ? "Wird geöffnet …" : "Auf GitHub öffnen"}</Button>
    {cliReady && <Button size="sm" variant="secondary" disabled={waiting} onClick={send}>{task === "send" ? "Wird gesendet …" : "Direkt senden"}</Button>}
    <div className="feedback-actions-more">
      <IconButton icon={<Copy size={14} />} title="Text kopieren" tooltip="Ohne GitHub-Konto weitergeben" tooltipSide="top" disabled={waiting} onClick={copyText} />
      <IconButton icon={<Download size={14} />} title="Als Datei speichern" tooltip="Ohne GitHub-Konto weitergeben" tooltipSide="top" disabled={waiting} onClick={save} />
      <Button size="sm" variant="ghost" disabled={task !== null} onClick={discard}>Verwerfen</Button>
    </div>
  </footer>;
}
