import type { FeedbackSectionProps } from "./types/feedback-form";

export function FeedbackPreview({ form }: FeedbackSectionProps) {
  return <pre className="feedback-preview" tabIndex={0} aria-label="Text der Meldung">{form.body()}</pre>;
}
