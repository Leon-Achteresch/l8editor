import type { ChatMessage } from "../types/ai-chat";

export const IMAGES_SENT_BACK = 2;

export function withRecentImages(messages: ChatMessage[], keep = IMAGES_SENT_BACK): ChatMessage[] {
  let kept = 0;
  return messages.toReversed().map((message) => ({
    ...message,
    content: message.content.toReversed().map((block) => {
      if (block.type !== "tool_result" || !block.image) return block;
      kept += 1;
      if (kept <= keep) return block;
      const { image: _dropped, ...rest } = block;
      return rest;
    }).toReversed(),
  })).toReversed();
}
