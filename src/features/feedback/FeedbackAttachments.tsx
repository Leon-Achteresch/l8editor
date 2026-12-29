import { FeedbackPart } from "./FeedbackPart";
import { FeedbackScreenshot } from "./FeedbackScreenshot";
import { LOG_PARTS } from "./lib/issue-body";
import type { FeedbackSectionProps } from "./types/feedback-form";

export function FeedbackAttachments({ form }: FeedbackSectionProps) {
  const parts = form.parts.filter((part) => form.draft.kind === "bug" || !LOG_PARTS.has(part.id));
  return <fieldset className="feedback-attachments" aria-busy={form.pending}>
    <legend>Wird mitgeschickt</legend>
    {parts.map((part) => <FeedbackPart key={part.id} part={part} onChange={(patch) => form.editPart(part.id, patch)} />)}
    <FeedbackScreenshot form={form} />
    {form.namesUnknown && <p role="alert">Das Projekt antwortet nicht. Prüfe selbst, ob Namen aus deinem Projekt im Text stehen.</p>}
  </fieldset>;
}
