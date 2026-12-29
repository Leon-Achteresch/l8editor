import { Bug, Lightbulb } from "lucide-react";
import { useEffect } from "react";
import { FeedbackDraftForm } from "@/features/feedback/FeedbackDraftForm";
import { useFeedbackStore } from "@/features/feedback/lib/feedback-store";
import type { FeedbackResult } from "@/features/feedback/types/feedback-form";
import { cardDraftId, finishedIssue, ISSUE_OPENED, ISSUE_SENT, parseIssueDraft } from "./lib/issue-prompt";
import type { AiCardProps } from "./types/ai-card";

export function AiIssueDraftCard({ call, result, arriving, busy, onAnswer }: AiCardProps) {
  const id = cardDraftId(call);
  const adopt = useFeedbackStore((state) => state.adopt);
  const stored = useFeedbackStore((state) => state.drafts.find((candidate) => candidate.id === id));
  const formId = useFeedbackStore((state) => state.formId);
  const pending = !result;
  const complete = pending && !arriving;
  const draft = parseIssueDraft(call.input);
  useEffect(() => {
    const parsed = parseIssueDraft(call.input);
    if (complete && parsed) adopt(id, parsed);
  }, [adopt, call, id, complete]);
  if (!draft) return <p className="ai-chat-status">Der Entwurf ist unvollständig. Beschreib kurz, was fehlt.</p>;
  const shown = stored?.draft ?? draft;
  const status = result?.is_error ? "Zurückgestellt" : result?.content === ISSUE_OPENED ? "Auf GitHub geöffnet" : result?.content.startsWith(ISSUE_SENT) ? "Gesendet" : "Verworfen";
  const Icon = shown.kind === "bug" ? Bug : Lightbulb;
  const editing = stored?.state === "editing" && formId !== id;
  const finish = (finished: FeedbackResult, url: string | null) => { if (pending && !busy) onAnswer(finishedIssue(finished, url)); };
  return <article className="ai-issue-draft" aria-label={`Meldung: ${shown.title}`}>
    {!editing && <>
      <header><Icon size={13} aria-hidden="true" /><span>{shown.kind === "bug" ? "Problem" : "Wunsch"}</span></header>
      <h3>{shown.title}</h3>
    </>}
    {stored && formId !== id ? <FeedbackDraftForm id={id} onFinish={finish} /> : !pending && <p className="ai-chat-status">{status}</p>}
  </article>;
}
