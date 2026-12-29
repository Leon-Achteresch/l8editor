import { beforeEach, expect, it } from "vitest";
import { useFeedbackStore } from "@/features/feedback/lib/feedback-store";
import { SUPERSEDED } from "./chat-notes";
import { cardDraftId, ISSUE_OPENED, ISSUE_SENDING, ISSUE_UNCLEAR, leaveIssueCard, parseIssueDraft } from "./issue-prompt";
import type { ToolUseBlock } from "../types/ai-chat";

const input = { kind: "bug", title: "Zoom", area: "Timeline", description: "Springt.", steps: ["A", "B"] };
const call: ToolUseBlock = { type: "tool_use", id: "call_0", name: "draft_issue", input };
const id = cardDraftId(call);
const store = useFeedbackStore.getState;

beforeEach(() => {
  useFeedbackStore.setState({ drafts: [], sendingId: null });
  const draft = parseIssueDraft(input);
  if (draft) store().adopt(id, draft);
});

it("tells the model what really happened to a card the user leaves", () => {
  store().setSending(id);
  expect(leaveIssueCard(call)).toBe(ISSUE_SENDING);
  store().setSending(null);
  store().update(id, { state: "opened", url: "x" });
  expect(leaveIssueCard(call)).toBe(ISSUE_OPENED);
  store().update(id, { state: "editing", tried: { title: "Zoom", body: "Springt." } });
  expect(leaveIssueCard(call)).toBe(ISSUE_UNCLEAR);
  expect(store().drafts).toHaveLength(1);
});

it("keeps changes of the user and drops an untouched draft", () => {
  store().edit(id, { expected: "Bleibt." });
  expect(leaveIssueCard(call)).toMatch(/Änderungen.*Bleibt\./);
  expect(store().drafts).toHaveLength(1);
  store().remove(id);
  expect(leaveIssueCard(call)).toBe(SUPERSEDED);
});

it("tells cards with the same id from different answers apart and reads older drafts", () => {
  expect(cardDraftId({ ...call, input: { ...input, title: "Anders" } })).not.toBe(id);
  expect(parseIssueDraft(input)).toMatchObject({ steps: "A\nB", expected: "" });
  expect(parseIssueDraft({ kind: "bug", title: "Alt", body: "### Beschreibung" })).toMatchObject({ area: "Sonstiges", description: "### Beschreibung" });
  expect(parseIssueDraft({ kind: "bug", title: "Leer" })).toBeNull();
});
