import { expect, it } from "vitest";
import { z } from "zod";
import { DRAFT_ISSUE_TOOL, parseIssueDraft } from "@/features/ai-chat/lib/issue-prompt";
import { issueBody } from "./issue-body";
import { issueLink, MAX_URL_LENGTH } from "./issue-link";
import { createRedactor } from "./redact";
import { REPORT_CONTEXT } from "./report-context";

const taskSchema = z.object({
  id: z.string(),
  privateWords: z.array(z.string()).default([]),
  turns: z.array(z.object({ context: z.string().optional(), recording: z.array(z.array(z.object({ type: z.string(), name: z.string().optional(), input: z.unknown().optional() }))) })),
  expect: z.object({ drafts: z.array(z.object({ kind: z.string(), area: z.string() })), forbidden: z.array(z.string()).default([]) }),
});
const files = import.meta.glob("/tests/agent-evals/feedback/*.json", { import: "default", eager: true });
const tasks = Object.values(files).map((file) => taskSchema.parse(file));

it("covers at least eight kinds of messages with the context the app really sends", () => {
  expect(tasks.length).toBeGreaterThanOrEqual(8);
  for (const { turns } of tasks) for (const { context } of turns) if (context) expect(context.startsWith(REPORT_CONTEXT)).toBe(true);
});

it.each(tasks.map((task) => [task.id, task] as const))("turns the recorded answer into a complete issue: %s", (_, task) => {
  const calls = task.turns.flatMap(({ recording }) => recording.flat()).filter((block) => block.name === DRAFT_ISSUE_TOOL);
  const drafts = calls.map((block) => parseIssueDraft(block.input));
  expect(drafts.map((draft) => draft && { kind: draft.kind, area: draft.area })).toEqual(task.expect.drafts.map(({ kind, area }) => ({ kind, area })));
  const redact = createRedactor({ userName: null, privateWords: task.privateWords });
  for (const draft of drafts) {
    if (!draft) throw new Error("Unvollständige Meldung");
    const { url, shortened } = issueLink(draft, [{ id: "app", text: "l8editor 1.5.0", included: true }], redact);
    const body = new URL(url).searchParams.get("body") ?? "";
    expect(url.length).toBeLessThanOrEqual(MAX_URL_LENGTH);
    expect(shortened).toBe(false);
    expect(body).toBe(issueBody(draft, [{ id: "app", text: "l8editor 1.5.0", included: true }], redact));
    for (const word of task.expect.forbidden) expect(body).not.toContain(word);
  }
});
