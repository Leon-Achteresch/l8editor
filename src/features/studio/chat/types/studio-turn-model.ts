import type { ChatMessage, ImageBlock, ToolResultBlock, ToolUseBlock } from "@/features/ai-chat/types/ai-chat";
import type { StudioContext } from "../../types/studio-context";
import type { StudioAnswer, StudioVersion } from "../../types/studio-thread";

export interface StudioRequest {
  text: string;
  context: StudioContext | null;
  images: ImageBlock[];
  lostImages: number;
  files: string[];
  reference: string | null;
}

export interface StudioWorkStepEntry {
  kind: "step";
  key: string;
  call: ToolUseBlock;
  result: ToolResultBlock | undefined;
}

export interface StudioWorkTextEntry {
  kind: "say";
  key: string;
  text: string;
}

export type StudioWorkEntry = StudioWorkStepEntry | StudioWorkTextEntry;

export interface StudioExport {
  path: string;
  width: number | null;
  height: number | null;
  seconds: number | null;
  bytes: number | null;
}

export type StudioTurnItem =
  | { kind: "work"; key: string; entries: StudioWorkEntry[] }
  | { kind: "text"; key: string; text: string }
  | { kind: "card"; key: string; call: ToolUseBlock; result: ToolResultBlock | undefined }
  | { kind: "agents"; key: string; call: ToolUseBlock; result: ToolResultBlock | undefined }
  | { kind: "suggestion"; key: string; source: string; reason: string }
  | { kind: "export"; key: string; exported: StudioExport }
  | { kind: "style"; key: string; name: string }
  | { kind: "note"; key: string; text: string };

export interface StudioTurnModel {
  key: string;
  start: number;
  request: StudioRequest | null;
  items: StudioTurnItem[];
  running: boolean;
  answer: StudioAnswer | null;
  versions: StudioVersion[];
}

export interface StudioTurnChunk {
  start: number;
  messages: ChatMessage[];
}
