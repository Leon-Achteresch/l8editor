import type { ChatMessage } from "../types/ai-chat";

const LONG_TALK_CHARS = 100_000;
const KEPT_RESULT_CHARS = 2_000;

export function isLongTalk(messages: ChatMessage[]) {
  let length = 0;
  for (const block of messages.flatMap((message) => message.content)) {
    if (block.type === "text") length += block.text.length;
    if (block.type === "tool_result") length += Math.min(block.content.length, KEPT_RESULT_CHARS);
    if (length > LONG_TALK_CHARS) return true;
  }
  return false;
}
