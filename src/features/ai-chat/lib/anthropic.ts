import { z } from "zod";
import type { ChatMessage, ContentBlock } from "../types/ai-chat";
import { ISSUE_SYSTEM_PROMPT, ISSUE_TOOLS } from "./issue-prompt";

const MESSAGES_URL = "https://api.anthropic.com/v1/messages";
export const CHAT_MODEL = "claude-sonnet-5-5";
const MAX_TOKENS = 4096;

const blockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text: z.string() }),
  z.object({ type: z.literal("tool_use"), id: z.string(), name: z.string(), input: z.unknown() }),
]);
const responseSchema = z.object({ content: z.array(z.unknown()) });
const errorSchema = z.object({ error: z.object({ message: z.string() }) });

function errorMessage(status: number, data: unknown) {
  if (status === 401) return "Der API-Key ist ungültig.";
  if (status === 429) return "Zu viele Anfragen. Bitte kurz warten.";
  if (status === 529) return "Anthropic ist gerade überlastet. Bitte erneut versuchen.";
  const parsed = errorSchema.safeParse(data);
  return parsed.success ? `Anthropic: ${parsed.data.error.message}` : `Anthropic antwortet mit ${status}.`;
}

export async function sendChat(apiKey: string, messages: ChatMessage[], signal?: AbortSignal): Promise<ContentBlock[]> {
  let response: Response;
  try {
    response = await fetch(MESSAGES_URL, {
      method: "POST",
      signal,
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: JSON.stringify({
        model: CHAT_MODEL,
        max_tokens: MAX_TOKENS,
        system: ISSUE_SYSTEM_PROMPT,
        tools: ISSUE_TOOLS,
        tool_choice: { type: "auto", disable_parallel_tool_use: true },
        messages,
      }),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error("Anthropic ist nicht erreichbar. Internetverbindung prüfen.");
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error(errorMessage(response.status, data));
  return responseSchema.parse(data).content.flatMap((block) => {
    const parsed = blockSchema.safeParse(block);
    return parsed.success ? [parsed.data] : [];
  });
}
