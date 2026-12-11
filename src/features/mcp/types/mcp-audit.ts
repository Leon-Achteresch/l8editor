import type { z } from "zod";
import type { mcpAuditEntrySchema } from "../lib/mcp-audit";

export type McpAuditEntry = z.infer<typeof mcpAuditEntrySchema>;
export type McpOutcome = McpAuditEntry["outcome"];
