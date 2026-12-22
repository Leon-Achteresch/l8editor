import { Bug, Lightbulb } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/error-message";
import { AiMarkdown } from "./AiMarkdown";
import { openIssueDraft } from "./lib/issue-link";
import { ISSUE_DISCARDED, ISSUE_OPENED, parseIssueDraft } from "./lib/issue-prompt";
import type { AiCardProps } from "./types/ai-card";

export function AiIssueDraftCard({ call, result, busy, onAnswer }: AiCardProps) {
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const draft = parseIssueDraft(call.input);
  if (!draft) return <p className="ai-chat-status">Der Entwurf ist unvollständig. Beschreib kurz, was fehlt.</p>;
  const status = !result ? "pending" : result.is_error ? "postponed" : result.content === ISSUE_OPENED ? "opened" : "discarded";
  const Icon = draft.kind === "bug" ? Bug : Lightbulb;
  const open = async () => {
    setOpening(true);
    setError(null);
    try { await openIssueDraft(draft); onAnswer(ISSUE_OPENED); }
    catch (reason) { setError(errorMessage(reason, "Issue-Entwurf konnte nicht geöffnet werden.")); }
    finally { setOpening(false); }
  };
  return <article className="ai-issue-draft" data-status={status} aria-label={`Issue-Entwurf: ${draft.title}`}>
    <header><Icon size={13} aria-hidden="true" /><span>{draft.kind === "bug" ? "Problem" : "Idee"}</span></header>
    <h3>{draft.title}</h3>
    <div className="ai-issue-draft-body"><AiMarkdown text={draft.body} /></div>
    {error && <p className="ai-tool-step-error" role="alert">{error}</p>}
    <footer>
      {status === "pending" && <>
        <Button size="sm" disabled={busy || opening} onClick={() => void open()}>Auf GitHub öffnen</Button>
        <Button size="sm" variant="ghost" disabled={busy || opening} onClick={() => onAnswer(ISSUE_DISCARDED)}>Verwerfen</Button>
      </>}
      {status === "opened" && <span>Auf GitHub geöffnet</span>}
      {status === "postponed" && <span>Zurückgestellt</span>}
      {status === "discarded" && <span>Verworfen</span>}
    </footer>
  </article>;
}
