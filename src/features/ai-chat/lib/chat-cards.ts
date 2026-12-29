import type { ComponentType } from "react";
import { AiIssueDraftCard } from "../AiIssueDraftCard";
import { AiGuideCard } from "../AiGuideCard";
import { SHOW_STEPS_TOOL } from "./guide-card";
import { cardDraftId, DRAFT_ISSUE_TOOL } from "./issue-prompt";
import type { ChatMessage, ToolResultBlock, ToolUseBlock } from "../types/ai-chat";
import type { AiCardProps } from "../types/ai-card";

export const CHAT_CARDS: ReadonlyMap<string, ComponentType<AiCardProps>> = new Map([[DRAFT_ISSUE_TOOL, AiIssueDraftCard], [SHOW_STEPS_TOOL, AiGuideCard]]);

export function isCardTool(name: string) {
  return CHAT_CARDS.has(name);
}

export function cardIds(messages: ChatMessage[]) {
  return messages.flatMap((message) => message.content.flatMap((block) => block.type === "tool_use" && isCardTool(block.name) ? [cardDraftId(block)] : []));
}

export function pendingCard(messages: ChatMessage[], answered: ToolResultBlock[] = []): ToolUseBlock | null {
  const last = messages.at(-1);
  if (last?.role !== "assistant") return null;
  return last.content.find((block): block is ToolUseBlock => block.type === "tool_use" && isCardTool(block.name) && !answered.some((result) => result.tool_use_id === block.id)) ?? null;
}
