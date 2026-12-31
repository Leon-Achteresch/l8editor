import { z } from "zod";
import type { ChatMessage } from "@/features/ai-chat/types/ai-chat";
import type { StudioThread } from "../types/studio-thread";
import { requestIn } from "../chat/lib/studio-turns";
import { shortTitle } from "./studio-queue";
import { TASKS_TOOL } from "./studio-tools";

const namedSchema = z.object({ name: z.string().trim().min(2).max(60) });

export function suggestedTitle(messages: ChatMessage[]): string | null {
  for (const block of messages.flatMap((message) => message.content)) {
    if (block.type !== "tool_use" || block.name !== TASKS_TOOL) continue;
    const named = namedSchema.safeParse(block.input);
    if (named.success) return named.data.name;
  }
  return null;
}

export function hasAutomaticTitle({ title, transcript }: StudioThread) {
  const first = transcript.messages.at(0)?.content.findLast((block) => block.type === "text");
  return first?.type === "text" && title === shortTitle(first.text);
}

export function proposedTitle({ transcript }: StudioThread): string | null {
  const named = suggestedTitle(transcript.messages.toReversed());
  if (named) return named;
  const request = transcript.messages.map((message) => requestIn(message)?.text).find((text) => text?.trim());
  return request ? shortTitle(request) : null;
}
