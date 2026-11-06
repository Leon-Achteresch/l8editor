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
}

export type ContentBlock = TextBlock | ToolUseBlock | ToolResultBlock;

export interface ChatMessage {
  role: "user" | "assistant";
  content: ContentBlock[];
}

export interface IssueDraft {
  title: string;
  body: string;
  kind: "bug" | "idea";
}

export interface CreatedIssue {
  number: number;
  url: string;
}

export type DraftState = { status: "pending" } | { status: "discarded" } | ({ status: "created" } & CreatedIssue);
