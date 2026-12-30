export interface AiConfirmRequest {
  id: string;
  tool: string;
  args: unknown;
  expires_in_ms: number;
  origin?: "mcp";
  thread?: string | null;
}
