export type ToolSupport = "tools" | "text" | "rejected";

export interface CheckedModel {
  request: string;
  support: ToolSupport | null;
}
