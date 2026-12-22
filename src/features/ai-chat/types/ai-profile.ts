export type AiProfileId = "codex" | "claude" | "anthropic" | "ollama" | "lmstudio" | "custom";

export interface AiProfile {
  id: AiProfileId;
  label: string;
  needsKey: boolean;
  ready: boolean;
  baseUrl: string | null;
  defaultModel: string | null;
}

export interface AiTarget {
  profile: AiProfileId;
  model: string;
  local: boolean;
}
