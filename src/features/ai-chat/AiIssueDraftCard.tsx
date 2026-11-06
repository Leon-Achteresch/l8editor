import { Bug, Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AiIssueDraftCardProps } from "./types/ai-issue-draft-card";

export function AiIssueDraftCard({ draft, state, busy, onConfirm, onDiscard }: AiIssueDraftCardProps) {
  const Icon = draft.kind === "bug" ? Bug : Lightbulb;
  return <article className="ai-issue-draft" data-status={state.status} aria-label={`Issue-Entwurf: ${draft.title}`}>
    <header><Icon size={13} aria-hidden="true" /><span>{draft.kind === "bug" ? "Problem" : "Idee"}</span></header>
    <h3>{draft.title}</h3>
    <div className="ai-issue-draft-body">{draft.body.split("\n").map((line, index) => line.startsWith("### ") ? <h4 key={index}>{line.slice(4)}</h4> : line.trim() && <p key={index}>{line}</p>)}</div>
    <footer>
      {state.status === "pending" && <>
        <Button size="sm" disabled={busy} onClick={onConfirm}>Issue anlegen</Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={onDiscard}>Verwerfen</Button>
      </>}
      {state.status === "created" && <a href={state.url} target="_blank" rel="noopener noreferrer">Issue #{state.number} angelegt</a>}
      {state.status === "discarded" && <span>Nicht angelegt</span>}
    </footer>
  </article>;
}
