import type { ChatMessage } from "@/features/ai-chat/types/ai-chat";
import { tasksSchema } from "../../lib/studio-tool-schemas";
import { TASKS_TOOL } from "../../lib/studio-tools";
import type { StudioTask } from "../types/studio-task-list";

export function latestTasks(messages: ChatMessage[]): StudioTask[] {
  const calls = messages.flatMap((message) => message.content).filter((block) => block.type === "tool_use" && block.name === TASKS_TOOL);
  const last = calls.at(-1);
  const parsed = tasksSchema.safeParse(last?.type === "tool_use" ? last.input : null);
  return parsed.success ? parsed.data.tasks : [];
}
