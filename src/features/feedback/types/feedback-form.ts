import type { useFeedbackForm } from "../hooks/use-feedback-form";
import type { FeedbackDraft, ReportPart } from "./feedback-draft";

export type FeedbackTask = "open" | "send" | "copy" | "save" | "capture";
export type FeedbackResult = "opened" | "sent" | "discarded";
export type FeedbackFinish = (result: FeedbackResult, url: string | null) => void;

export interface FeedbackNotice {
  tone: "info" | "error";
  text: string;
  field?: "description";
}

export interface FeedbackDraftFormProps {
  id: string;
  onFinish: FeedbackFinish;
}

export interface FeedbackSectionProps {
  form: ReturnType<typeof useFeedbackForm>;
}

export interface FeedbackFieldProps {
  label: string;
  value: string;
  placeholder?: string;
  rows?: number;
  invalid?: boolean;
  onChange: (value: string) => void;
}

export interface FeedbackPartProps {
  part: ReportPart;
  onChange: (patch: Partial<ReportPart>) => void;
}

export interface SimilarIssuesProps {
  draft: FeedbackDraft;
}

export interface FeedbackPanelProps {
  id: string;
  onClose: () => void;
}
