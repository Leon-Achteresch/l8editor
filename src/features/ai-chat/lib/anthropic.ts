import { invoke } from "@tauri-apps/api/core";
import { z } from "zod";
import type { ChatMessage, ContentBlock } from "../types/ai-chat";
import { ISSUE_SYSTEM_PROMPT, ISSUE_TOOLS } from "./issue-prompt";

export const CHAT_MODEL = "claude-sonnet-5-5";
const MAX_TOKENS = 4096;

const blockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text: z.string() }),
  z.object({ type: z.literal("tool_use"), id: z.string(), name: z.string(), input: z.unknown() }),
]);
const contentSchema = z.array(z.unknown());

export async function sendChat(messages: ChatMessage[], signal?: AbortSignal): Promise<ContentBlock[]> {
  const id = crypto.randomUUID();
  const cancel = () => { void invoke("ai_cancel", { id }); };
  signal?.addEventListener("abort", cancel, { once: true });
  const content = await invoke<unknown>("ai_anthropic_message", { id, request: {
    model: CHAT_MODEL,
    max_tokens: MAX_TOKENS,
    system: ISSUE_SYSTEM_PROMPT,
    tools: ISSUE_TOOLS,
    tool_choice: { type: "auto", disable_parallel_tool_use: true },
    messages,
  } }).finally(() => signal?.removeEventListener("abort", cancel));
  signal?.throwIfAborted();
  return contentSchema.parse(content).flatMap((block) => {
    const parsed = blockSchema.safeParse(block);
    return parsed.success ? [parsed.data] : [];
  });
}
