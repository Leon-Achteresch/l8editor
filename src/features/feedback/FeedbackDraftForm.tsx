import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { FeedbackActions } from "./FeedbackActions";
import { FeedbackAttachments } from "./FeedbackAttachments";
import { FeedbackFields } from "./FeedbackFields";
import { FeedbackOutcome } from "./FeedbackOutcome";
import { FeedbackPreview } from "./FeedbackPreview";
import { SimilarIssues } from "./SimilarIssues";
import { useFeedbackForm } from "./hooks/use-feedback-form";
import type { FeedbackDraftFormProps } from "./types/feedback-form";
import "./feedback.css";

export function FeedbackDraftForm({ id, onFinish }: FeedbackDraftFormProps) {
  const form = useFeedbackForm(id, onFinish);
  if (form.state !== "editing") return <FeedbackOutcome form={form} />;
  return <form className="feedback-form" aria-label="Meldung" onSubmit={form.open}>
    <FeedbackFields form={form} />
    <SimilarIssues draft={form.draft} />
    <FeedbackAttachments form={form} />
    <MotionDisclosure title="Vorschau" lazy><FeedbackPreview form={form} /></MotionDisclosure>
    <p className="feedback-hint">Öffentlich auf GitHub. {form.namesUnknown ? "Pfade und Schlüssel" : "Pfade, Schlüssel und Projektnamen"} sind entfernt.</p>
    {form.notice && <p className="feedback-hint" role={form.notice.tone === "error" ? "alert" : "status"} data-tone={form.notice.tone}>{form.notice.text}</p>}
    <FeedbackActions form={form} />
  </form>;
}
