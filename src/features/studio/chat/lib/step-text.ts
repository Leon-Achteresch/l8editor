import { commandNames, toolDetail, toolLabel } from "@/features/ai-chat/lib/tool-labels";
import type { ToolUseBlock } from "@/features/ai-chat/types/ai-chat";
import { stageStepText } from "./stage-step-text";

const RUN_COMMAND = "command_run";
const COMMAND_TOOLS = new Set([RUN_COMMAND, "command_batch"]);
const COMMAND_ID = /^[a-z]\w*(?:\.\w+)+$/i;
const PLAIN_NAMES: ReadonlyMap<string, string> = new Map([["Null-Objekt", "Unsichtbare Steuerebene"]]);
const SHOWN_COMMANDS = 3;

export function stepText(call: ToolUseBlock, running = false): { name: string; detail: string | null } {
  const stage = stageStepText(call, running);
  if (stage) return stage;
  const commands = COMMAND_TOOLS.has(call.name) ? commandNames(call.input) : [];
  if (!commands.length) return { name: toolLabel(call.name), detail: toolDetail(call.input) };
  const known = commands.filter((name) => !COMMAND_ID.test(name)).map((name) => PLAIN_NAMES.get(name) ?? name);
  if (!known.length) return { name: toolLabel(RUN_COMMAND), detail: commands.join(", ") };
  const shown = known.slice(0, SHOWN_COMMANDS);
  const more = commands.length - shown.length;
  return { name: shown.join(", "), detail: more > 0 ? `und ${more} weitere` : null };
}
