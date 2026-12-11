import { Channel, invoke } from "@tauri-apps/api/core";
import { z } from "zod";
import type { ChatMessage, ContentBlock } from "../types/ai-chat";
import { ISSUE_SYSTEM_PROMPT, ISSUE_TOOLS } from "./issue-prompt";

const CHAT_PROFILE = "anthropic";
const CHAT_MODEL = "claude-sonnet-5-5";
const MAX_TOKENS = 4096;

const blockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text: z.string() }),
  z.object({ type: z.literal("tool_use"), id: z.string(), name: z.string(), input: z.unknown() }),
]);
const responseSchema = z.object({ content: z.array(z.unknown()) });

export async function sendChat(messages: ChatMessage[], signal?: AbortSignal): Promise<ContentBlock[]> {
  const id = crypto.randomUUID();
  const cancel = () => { void invoke("ai_cancel", { id }); };
  signal?.addEventListener("abort", cancel, { once: true });
  const response = await invoke<unknown>("ai_chat", {
    id,
    profile: CHAT_PROFILE,
    request: { model: CHAT_MODEL, system: ISSUE_SYSTEM_PROMPT, tools: ISSUE_TOOLS, messages, maxTokens: MAX_TOKENS, singleToolCall: true },
    onEvent: new Channel<unknown>(),
  }).finally(() => signal?.removeEventListener("abort", cancel));
  signal?.throwIfAborted();
  return responseSchema.parse(response).content.flatMap((block) => {
    const parsed = blockSchema.safeParse(block);
    return parsed.success ? [parsed.data] : [];
  });
}
