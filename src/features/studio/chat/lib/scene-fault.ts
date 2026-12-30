import type { ToolUseBlock } from "@/features/ai-chat/types/ai-chat";
import { CODE_SCENE_TOOL } from "../../lib/studio-tools";

const FAULT = /^(?:Fehler im Szenencode|Die Szene ist fehlgeschlagen)\b/;

export function isSceneFault(call: ToolUseBlock, failure: string | null): failure is string {
  return call.name === CODE_SCENE_TOOL && failure !== null && FAULT.test(failure);
}
