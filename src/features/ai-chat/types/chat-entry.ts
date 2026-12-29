import type { AgentAnswer, ImageBlock, ToolUseBlock } from "./ai-chat";

export type ChatEntry =
  | { kind: "user"; key: string; text: string; images: ImageBlock[]; report: boolean; reference: string | null }
  | { kind: "text"; key: string; text: string }
  | { kind: "note"; key: string; text: string }
  | { kind: "steps"; key: string; calls: ToolUseBlock[] }
  | { kind: "card"; key: string; call: ToolUseBlock }
  | { kind: "undo"; key: string; answer: AgentAnswer };
