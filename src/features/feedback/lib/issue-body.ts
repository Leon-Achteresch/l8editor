import type { FeedbackDraft, ReportPart } from "../types/feedback-draft";
import { cut } from "./cut";
import { PART_LABELS } from "./report-parts";

export const LOG_PARTS: ReadonlySet<string> = new Set(["errors", "crash"]);
const NUMBERED = /^\s*(?:\d+[.)]|[-*])\s+/;
const MENTION = /(^|[^\p{L}\p{N}_`])@(?=[A-Za-z0-9])/gu;

function numbered(steps: string) {
  return steps.split("\n").map((line) => line.replace(NUMBERED, "").trim()).filter(Boolean).map((line, index) => `${index + 1}. ${line}`).join("\n");
}

function fenced(text: string) {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longest + 1);
  return `${fence}text\n${text}\n${fence}`;
}

function section(title: string, text: string) {
  return text.trim() ? `### ${title}\n${text.trim()}` : "";
}

const MAX_BODY_LENGTH = 60_000;
const LIMITED_LENGTH = 8_000;

export function acceptedBody(draft: FeedbackDraft, parts: ReportPart[], redact: (text: string) => string) {
  const body = issueBody(draft, parts, redact);
  return body.length > MAX_BODY_LENGTH ? issueBody(draft, parts, redact, LIMITED_LENGTH, LIMITED_LENGTH) : body;
}

export function issueBody(draft: FeedbackDraft, parts: ReportPart[], redact: (text: string) => string, logLength = Number.POSITIVE_INFINITY, textLength = Number.POSITIVE_INFINITY) {
  const own = (text: string) => cut(redact(text), textLength).replace(MENTION, "$1@\u200b");
  const bug = draft.kind === "bug";
  const included = parts.filter((part) => part.included && part.text.trim() && (!LOG_PARTS.has(part.id) || (bug && logLength > 0)));
  const facts = included.filter((part) => !LOG_PARTS.has(part.id)).map((part) => `- ${PART_LABELS[part.id]}: ${cut(redact(part.text).replace(/\s+/g, " ").trim(), textLength)}`);
  return [
    section(bug ? "Beschreibung" : "Wunsch", own(draft.description)),
    bug && section("Schritte zum Nachstellen", numbered(own(draft.steps))),
    bug && section("Erwartet", own(draft.expected)),
    bug && section("Tatsächlich", own(draft.actual)),
    section("Angaben", [`- Art: ${bug ? "Problem" : "Wunsch"}`, `- Bereich: ${draft.area}`, ...facts].join("\n")),
    ...included.filter((part) => LOG_PARTS.has(part.id)).map((part) => section(PART_LABELS[part.id], fenced(cut(redact(part.text).trim(), logLength)))),
  ].filter(Boolean).join("\n\n");
}
