import type { ChatMessage, LiveAnswer, ToolResultBlock, TurnEvent } from "../types/ai-chat";

export const EMPTY_ANSWER: LiveAnswer = { messages: [], text: "" };

function withResult(messages: ChatMessage[], result: ToolResultBlock): ChatMessage[] {
  const last = messages.at(-1);
  if (last?.role !== "user") return [...messages, { role: "user", content: [result] }];
  return [...messages.slice(0, -1), { ...last, content: [...last.content, result] }];
}

export function applyTurnEvent(live: LiveAnswer, event: TurnEvent): LiveAnswer {
  if (event.type === "text") return { ...live, text: live.text + event.text };
  if (event.type === "message") return { messages: [...live.messages, event.message], text: "" };
  return { ...live, messages: withResult(live.messages, event.result) };
}
