import { z } from "zod";
import type { IssueDraft } from "../types/ai-chat";

export const DRAFT_ISSUE_TOOL = "draft_issue";

const draftSchema = z.object({ kind: z.enum(["bug", "idea"]), title: z.string().trim().min(1).max(200), body: z.string().trim().min(1) });

export function parseIssueDraft(input: unknown): IssueDraft | null {
  const result = draftSchema.safeParse(input);
  return result.success ? result.data : null;
}
