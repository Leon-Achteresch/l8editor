import type { ChatMessage, ToolResultBlock } from "../types/ai-chat";

export function toolResults(messages: ChatMessage[], pending: ToolResultBlock[]): Map<string, ToolResultBlock> {
  const blocks = messages.flatMap((message) => message.content).concat(pending);
  return new Map(blocks.flatMap((block) => block.type === "tool_result" ? [[block.tool_use_id, block] as const] : []));
}
