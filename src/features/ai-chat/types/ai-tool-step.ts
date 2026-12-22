import type { ToolResultBlock, ToolUseBlock } from "./ai-chat";

export interface AiToolStepProps {
  call: ToolUseBlock;
  result: ToolResultBlock | undefined;
  running?: boolean;
}
