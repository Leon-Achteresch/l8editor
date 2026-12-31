import type { ChatMessage } from "@/features/ai-chat/types/ai-chat";

export function latestPicture(messages: ChatMessage[]): string | null {
  for (const message of messages.toReversed()) {
    const block = message.content.findLast((part) => part.type === "tool_result" && part.image);
    if (block?.type === "tool_result" && block.image) return block.image;
  }
  return null;
}
