import { draftTitle } from "./draft-title";
import type { FeedbackDraft } from "../types/feedback-draft";
import type { OpenIssue } from "../types/feedback-facts";

const MAX_SHOWN = 3;
const MIN_SHARED = 2;
const MIN_SCORE = 0.34;
const MIN_WORD_LENGTH = 4;
const STEM_LENGTH = 6;
const STOP_WORDS = new Set("aber alle auch beim dann dass dein diese dieser dieses doch eine einem einen einer eines fehler funktioniert geht habe haben hier immer jetzt kann keine kein mein mehr muss nach nicht noch nur oder ohne sein sich sind soll über wenn werden wird wurde when with that this does have from error should would".split(" "));

function stems(text: string) {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return new Set(words.filter((word) => word.length >= MIN_WORD_LENGTH && !STOP_WORDS.has(word)).map((word) => word.slice(0, STEM_LENGTH)));
}

export function similarIssues(draft: FeedbackDraft, issues: OpenIssue[]): OpenIssue[] {
  const title = stems(`${draftTitle(draft)} ${draft.area}`);
  const whole = new Set([...title, ...stems(draft.description)]);
  if (title.size < MIN_SHARED) return [];
  return issues
    .map((issue) => {
      const other = stems(issue.title);
      const shared = [...other].filter((stem) => whole.has(stem)).length;
      return { issue, shared, score: shared / Math.max(1, Math.min(other.size, title.size)) };
    })
    .filter(({ shared, score }) => shared >= MIN_SHARED && score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score || b.shared - a.shared)
    .slice(0, MAX_SHOWN)
    .map(({ issue }) => issue);
}
