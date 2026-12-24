import { z } from "zod";
import type { ToolResultBlock, ToolUseBlock } from "../types/ai-chat";
import { unpacked } from "./tool-labels";

export const DECLINED = "Vom Nutzer abgelehnt.";
export const UNANSWERED = "Nicht ausgeführt: Die Rückfrage blieb eine Minute unbeantwortet.";
export const STEP_LIMIT = "Nicht ausgeführt: Die Antwort hat die Höchstzahl an Schritten erreicht.";
const batchSchema = z.object({ failed: z.number(), results: z.array(z.object({ ok: z.boolean() })) });

function parsed(content: string): unknown {
  try { return JSON.parse(content); }
  catch { return null; }
}

export function toolFailure(call: ToolUseBlock, result: ToolResultBlock | undefined): string | null {
  if (!result) return null;
  if (result.is_error) return result.content;
  if (call.name !== "command_batch") return null;
  const batch = batchSchema.safeParse(parsed(result.content));
  if (!batch.success || !batch.data.failed) return null;
  const { results } = batch.data;
  const planned = unpacked(call.input && typeof call.input === "object" && "steps" in call.input ? call.input.steps : null);
  return `Geklappt: ${results.filter((step) => step.ok).length} von ${Array.isArray(planned) ? planned.length : results.length} Schritten.`;
}
