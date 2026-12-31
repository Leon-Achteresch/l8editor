import type { ToolResultBlock, ToolUseBlock } from "@/features/ai-chat/types/ai-chat";
import { delegatedSchema, delegateSchema, parsedResult } from "../../lib/studio-tool-schemas";
import type { StudioThreadMeta } from "../../types/studio-thread";
import type { StudioAgentTask } from "../types/studio-chat-props";

export function agentTasks(call: ToolUseBlock, result: ToolResultBlock | undefined, children: StudioThreadMeta[]): StudioAgentTask[] {
  const wanted = delegateSchema.safeParse(call.input);
  const finished = result ? delegatedSchema.safeParse(parsedResult(result.content)) : null;
  if (finished?.success) return finished.data.results.map(({ child, title, state, text, seconds, error }) => ({ child, title, text, seconds: seconds ?? null, error: state === "failed" ? error ?? "Nicht geklappt" : null, stopped: state === "stopped" }));
  const left = [...children];
  const known = (wanted.success ? wanted.data.tasks : []).map(({ title }): StudioAgentTask => {
    const index = left.findIndex((child) => child.title === title);
    const [child] = index < 0 ? [] : left.splice(index, 1);
    return { title, child: child?.id ?? null, text: "", seconds: null, error: result?.is_error ? result.content : null, stopped: false };
  });
  const open = known.map((task) => task.child === null && left.length ? { ...task, child: left.shift()?.id ?? null } : task);
  return [...open, ...left.map(({ id, title }): StudioAgentTask => ({ title, child: id, text: "", seconds: null, error: null, stopped: false }))];
}
