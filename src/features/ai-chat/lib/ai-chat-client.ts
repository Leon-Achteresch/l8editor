import { Channel, invoke } from "@tauri-apps/api/core";
import { z } from "zod";
import { withRecentImages } from "./recent-images";
import type { AgentTurn, ChatMessage } from "../types/ai-chat";
import type { AiTarget } from "../types/ai-profile";

const toolResultSchema = z.object({ type: z.literal("tool_result"), tool_use_id: z.string(), content: z.string(), is_error: z.boolean().optional(), image: z.string().optional() });
const blockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text: z.string() }),
  z.object({ type: z.literal("tool_use"), id: z.string(), name: z.string(), input: z.unknown() }),
  toolResultSchema,
]);
const turnSchema = z.object({
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.array(blockSchema) })),
  pendingResults: z.array(toolResultSchema),
  undoable: z.boolean(),
});

export async function sendAgentTurn(id: string, target: AiTarget, messages: ChatMessage[], signal?: AbortSignal): Promise<AgentTurn> {
  const cancel = () => { void invoke("ai_cancel", { id }); };
  signal?.addEventListener("abort", cancel, { once: true });
  const response = await invoke<unknown>("ai_agent", {
    id,
    profile: target.profile,
    model: target.model,
    messages: withRecentImages(messages),
    onEvent: new Channel<unknown>(),
  }).finally(() => signal?.removeEventListener("abort", cancel));
  signal?.throwIfAborted();
  return turnSchema.parse(response);
}

export async function undoAnswer(id: string): Promise<void> {
  await invoke("ai_undo_answer", { id });
}
