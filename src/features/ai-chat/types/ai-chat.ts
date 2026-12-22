import type { OpenProject } from "@/types/project-state";

export interface TextBlock {
  type: "text";
  text: string;
}

export interface ImageBlock {
  type: "image";
  media_type: string;
  data: string;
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

export type ContentBlock = TextBlock | ImageBlock | ToolUseBlock | ToolResultBlock;

export interface ChatMessage {
  role: "user" | "assistant";
  content: ContentBlock[];
}

export interface AgentTurn {
  messages: ChatMessage[];
  pendingResults: ToolResultBlock[];
  undoable: boolean;
  projectEpoch: number | null;
  error: string | null;
}

export type TurnEvent =
  | { type: "text"; text: string }
  | { type: "message"; message: ChatMessage }
  | { type: "result"; result: ToolResultBlock };

export interface LiveAnswer {
  messages: ChatMessage[];
  text: string;
}

export interface AgentAnswer {
  id: string;
  end: number;
  undone: boolean;
}

export interface Transcript {
  messages: ChatMessage[];
  pendingResults: ToolResultBlock[];
  local: boolean;
}

export interface Conversation extends Transcript {
  answers: AgentAnswer[];
  project: OpenProject | null;
}

export interface ChatError {
  message: string;
  retry: boolean;
}

export interface RunningAnswer {
  id: string;
  savePath: string | null;
}

export interface IssueDraft {
  title: string;
  body: string;
  kind: "bug" | "idea";
}
