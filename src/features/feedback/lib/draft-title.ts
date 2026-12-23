import type { FeedbackDraft } from "../types/feedback-draft";
import { cut } from "./cut";

const MAX_DERIVED_LENGTH = 80;
const SENTENCE_END = /[.!?](?=\s|$)|\n/;

export function draftTitle({ title, description }: FeedbackDraft) {
  if (title.trim()) return title.trim();
  const text = description.trim();
  const end = text.search(SENTENCE_END);
  return cut((end > 0 ? text.slice(0, end) : text).trim(), MAX_DERIVED_LENGTH);
}
