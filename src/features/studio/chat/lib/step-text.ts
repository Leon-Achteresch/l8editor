import { toolDetail, toolLabel } from "@/features/ai-chat/lib/tool-labels";
import type { ToolUseBlock } from "@/features/ai-chat/types/ai-chat";

const COMMAND_TOOLS = new Set(["command_run", "command_batch"]);
const SHOWN_COMMANDS = 3;

export function stepText(call: ToolUseBlock): { name: string; detail: string | null } {
  const detail = toolDetail(call.input);
  if (!detail || !COMMAND_TOOLS.has(call.name)) return { name: toolLabel(call.name), detail };
  const commands = detail.split(", ");
  const more = commands.length - SHOWN_COMMANDS;
  return { name: commands.slice(0, SHOWN_COMMANDS).join(", "), detail: more > 0 ? `und ${more} weitere` : null };
}
