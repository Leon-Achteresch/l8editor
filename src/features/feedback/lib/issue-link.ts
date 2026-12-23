import { invoke, isTauri } from "@tauri-apps/api/core";
import type { FeedbackDraft, FeedbackKind, ReportPart } from "../types/feedback-draft";
import { draftTitle } from "./draft-title";
import { issueBody } from "./issue-body";

const NEW_ISSUE_URL = "https://github.com/Leon-Achteresch/l8editor/issues/new";
const LABELS: Record<FeedbackKind, string> = { bug: "bug", idea: "enhancement" };
export const MAX_TITLE_LENGTH = 200;
export const MAX_URL_LENGTH = 7_000;
const LIMITS: [number, number][] = [[1_000, Number.POSITIVE_INFINITY], [300, Number.POSITIVE_INFINITY], ...[2_000, 1_000, 500, 250, 120, 60, 30].map((length): [number, number] => [0, length])];
export const SHORTENED_NOTE = "_Gekürzt, weil der Text zu lang für die Adresse war._";

function build(kind: FeedbackKind, title: string, body: string) {
  return `${NEW_ISSUE_URL}?${new URLSearchParams({ title, body, labels: LABELS[kind] })}`;
}

export function issueTitle(draft: FeedbackDraft, redact: (text: string) => string) {
  return Array.from(redact(draftTitle(draft)).replace(/\s+/g, " ").trim()).slice(0, MAX_TITLE_LENGTH).join("");
}

export function issueLink(draft: FeedbackDraft, parts: ReportPart[], redact: (text: string) => string) {
  const title = issueTitle(draft, redact);
  const whole = build(draft.kind, title, issueBody(draft, parts, redact));
  if (whole.length <= MAX_URL_LENGTH) return { url: whole, shortened: false };
  const shorter = LIMITS.map(([logLength, textLength]) => () => build(draft.kind, title, `${issueBody(draft, parts, redact, logLength, textLength)}\n\n${SHORTENED_NOTE}`));
  for (const next of shorter) {
    const url = next();
    if (url.length <= MAX_URL_LENGTH) return { url, shortened: true };
  }
  return { url: build(draft.kind, title, SHORTENED_NOTE), shortened: true };
}

export async function openIssue(url: string) {
  if (isTauri()) await invoke("open_issue", { url });
  else window.open(url, "_blank", "noopener,noreferrer");
}
