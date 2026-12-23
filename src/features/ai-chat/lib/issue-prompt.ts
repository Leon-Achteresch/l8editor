import { z } from "zod";
import { AREAS, OTHER_AREA } from "@/features/feedback/lib/areas";
import { useFeedbackStore } from "@/features/feedback/lib/feedback-store";
import type { ToolUseBlock } from "../types/ai-chat";
import type { FeedbackDraft } from "@/features/feedback/types/feedback-draft";
import type { FeedbackResult } from "@/features/feedback/types/feedback-form";
import { SUPERSEDED } from "./chat-notes";

export const DRAFT_ISSUE_TOOL = "draft_issue";
export const ISSUE_OPENED = "Der Entwurf ist im Browser auf GitHub geöffnet. Der Nutzer sendet ihn dort selbst ab.";
export const ISSUE_SENT = "Die Meldung ist gesendet";
export const ISSUE_SENDING = "Die Meldung wird gerade direkt gesendet. Das Ergebnis steht noch nicht fest.";
export const ISSUE_UNCLEAR = "Unklar, ob die Meldung angekommen ist: GitHub hat beim direkten Senden nicht geantwortet. Der Entwurf ist noch da; der Nutzer kann erneut senden, dabei wird zuerst nachgesehen.";
export const ISSUE_DISCARDED = "Vom Nutzer verworfen, nicht angelegt.";
const MAX_TITLE_LENGTH = 200;

const text = z.string().trim().catch("");
const draftSchema = z.object({
  kind: z.enum(["bug", "idea"]),
  title: z.string().trim().min(1).transform((title) => title.slice(0, MAX_TITLE_LENGTH)),
  area: z.string().refine((area) => AREAS.includes(area)).catch(OTHER_AREA),
  description: text,
  body: text,
  steps: z.union([z.array(z.string()).transform((steps) => steps.join("\n")), z.string()]).catch(""),
  expected: text,
  actual: text,
}).transform(({ body, description, ...draft }) => ({ ...draft, description: description || body })).refine(({ description }) => description.length > 0);

export function parseIssueDraft(input: unknown): FeedbackDraft | null {
  const result = draftSchema.safeParse(input);
  return result.success ? result.data : null;
}

export function finishedIssue(result: FeedbackResult, url: string | null) {
  if (result === "opened") return ISSUE_OPENED;
  return result === "sent" ? `${ISSUE_SENT}: ${url ?? "Adresse unbekannt"}` : ISSUE_DISCARDED;
}

function checksum(text: string) {
  return Array.from(text).reduce((sum, character) => (sum * 31 + (character.codePointAt(0) ?? 0)) >>> 0, 7).toString(36);
}

export function cardDraftId(call: ToolUseBlock) {
  return `${call.id}-${checksum(JSON.stringify(call.input) ?? "")}`;
}

export function leaveIssueCard(call: ToolUseBlock) {
  const id = cardDraftId(call);
  const { drafts, remove, sendingId } = useFeedbackStore.getState();
  if (sendingId === id) return ISSUE_SENDING;
  const stored = drafts.find((candidate) => candidate.id === id);
  if (stored?.state === "opened" || stored?.state === "sent") return finishedIssue(stored.state, stored.url);
  if (stored?.tried) return ISSUE_UNCLEAR;
  if (stored?.edited) return `${SUPERSEDED} Stand des Entwurfs nach seinen Änderungen: ${JSON.stringify(stored.draft)}`;
  remove(id);
  return SUPERSEDED;
}
