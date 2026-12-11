import { Channel, invoke } from "@tauri-apps/api/core";
import { z } from "zod";
import type { AgentTurn, ChatMessage } from "../types/ai-chat";

const CHAT_PROFILE = "anthropic";
const CHAT_MODEL = "claude-sonnet-5-5";

const toolResultSchema = z.object({ type: z.literal("tool_result"), tool_use_id: z.string(), content: z.string(), is_error: z.boolean().optional() });
const blockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text: z.string() }),
  z.object({ type: z.literal("tool_use"), id: z.string(), name: z.string(), input: z.unknown() }),
  toolResultSchema,
]);
const turnSchema = z.object({
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.array(blockSchema) })),
  pendingResults: z.array(toolResultSchema),
});

export async function sendAgentTurn(messages: ChatMessage[], signal?: AbortSignal): Promise<AgentTurn> {
  const id = crypto.randomUUID();
  const cancel = () => { void invoke("ai_cancel", { id }); };
  signal?.addEventListener("abort", cancel, { once: true });
  const response = await invoke<unknown>("ai_agent", {
    id,
    profile: CHAT_PROFILE,
    model: CHAT_MODEL,
    messages,
    onEvent: new Channel<unknown>(),
  }).finally(() => signal?.removeEventListener("abort", cancel));
  signal?.throwIfAborted();
  return turnSchema.parse(response);
}
