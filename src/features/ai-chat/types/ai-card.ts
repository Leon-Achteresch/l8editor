import type { ToolResultBlock, ToolUseBlock } from "./ai-chat";

export interface AiCardProps {
  call: ToolUseBlock;
  result: ToolResultBlock | undefined;
  busy: boolean;
  onAnswer: (content: string) => void;
}
