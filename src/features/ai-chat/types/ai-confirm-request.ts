export interface AiConfirmRequest {
  id: string;
  tool: string;
  args: unknown;
  origin?: "mcp";
}
