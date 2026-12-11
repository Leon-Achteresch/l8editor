import type { z } from "zod";
import type { mcpClientSchema } from "../lib/mcp-clients";

export type McpClient = z.infer<typeof mcpClientSchema>;
