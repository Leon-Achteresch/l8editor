export interface TextBlock {
  type: "text";
  text: string;
}

export interface ToolUseBlock {
  type: "tool_use";
  id: string;
  name: string;
  input: unknown;
}

export interface ToolResultBlock {
  type: "tool_result";
  tool_use_id: string;
  content: string;
  is_error?: boolean;
  image?: string;
}

export type ContentBlock = TextBlock | ToolUseBlock | ToolResultBlock;

export interface ChatMessage {
  role: "user" | "assistant";
  content: ContentBlock[];
}

export interface AgentTurn {
  messages: ChatMessage[];
  pendingResults: ToolResultBlock[];
  undoable: boolean;
}

export interface AgentAnswer {
  id: string;
  end: number;
}

export interface IssueDraft {
  title: string;
  body: string;
  kind: "bug" | "idea";
}

export type DraftState = { status: "pending" } | { status: "discarded" } | { status: "opened"; url: string };
