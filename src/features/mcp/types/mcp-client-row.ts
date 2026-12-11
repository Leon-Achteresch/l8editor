import type { McpClient } from "./mcp-client";

export interface McpClientRowProps {
  client: McpClient;
  busy: boolean;
  error: string | null;
  onToggle: () => void;
}
