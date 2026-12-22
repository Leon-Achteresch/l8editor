import type { ComponentType } from "react";
import { AiIssueDraftCard } from "../AiIssueDraftCard";
import { DRAFT_ISSUE_TOOL } from "./issue-prompt";
import type { ChatMessage, ToolUseBlock } from "../types/ai-chat";
import type { AiCardProps } from "../types/ai-card";

export const CHAT_CARDS: ReadonlyMap<string, ComponentType<AiCardProps>> = new Map([[DRAFT_ISSUE_TOOL, AiIssueDraftCard]]);

export function isCardTool(name: string) {
  return CHAT_CARDS.has(name);
}

export function pendingCard(messages: ChatMessage[]): ToolUseBlock | null {
  const last = messages.at(-1);
  if (last?.role !== "assistant") return null;
  return last.content.find((block): block is ToolUseBlock => block.type === "tool_use" && isCardTool(block.name)) ?? null;
}
