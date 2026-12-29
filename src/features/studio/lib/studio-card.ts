import { pendingCard } from "@/features/ai-chat/lib/chat-cards";
import type { ToolUseBlock } from "@/features/ai-chat/types/ai-chat";
import type { StudioThread } from "../types/studio-thread";
import { ASK_USER_TOOL } from "./studio-tools";

function openQuestion({ transcript }: StudioThread): ToolUseBlock | null {
  const last = transcript.messages.at(-1);
  if (last?.role !== "assistant") return null;
  return last.content.find((block): block is ToolUseBlock => block.type === "tool_use" && block.name === ASK_USER_TOOL && !transcript.pendingResults.some((result) => result.tool_use_id === block.id)) ?? null;
}

export function threadCard(thread: StudioThread): ToolUseBlock | null {
  return openQuestion(thread) ?? pendingCard(thread.transcript.messages, thread.transcript.pendingResults);
}
