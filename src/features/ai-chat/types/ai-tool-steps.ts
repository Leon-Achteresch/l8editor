import type { ToolResultBlock, ToolUseBlock } from "./ai-chat";

export interface AiToolStepsProps {
  calls: ToolUseBlock[];
  results: Map<string, ToolResultBlock>;
  running: boolean;
}
