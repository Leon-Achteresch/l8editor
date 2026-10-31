import { Check } from "lucide-react";
import { LegalNotices } from "./legal-notices";
import type { EditorStatusProps } from "./types/editor-status";

export function EditorStatus({ connected, busy, dirty, frameRate }: EditorStatusProps) {
  return <footer className="editor-status">
    <span className="engine-status" data-studio-badge={busy ? "accent" : connected ? "success" : "danger"}>{busy ? "Wird aktualisiert …" : connected ? "Engine verbunden" : "Engine offline"}</span>
    {connected && <span className="save-status">{!dirty && <Check size={12} aria-hidden="true" />}{dirty ? "Ungespeicherte Änderungen" : "Auf aktuellem Stand"}</span>}
    <span className="status-spacer" />{frameRate && <span className="mono">{Number(frameRate.toFixed(2))} fps</span>}<LegalNotices />
  </footer>;
}
