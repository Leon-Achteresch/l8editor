import type { z } from "zod";
import type { mcpSettingsSchema } from "../lib/mcp-settings";

export type McpSettings = z.infer<typeof mcpSettingsSchema>;
export type McpMode = McpSettings["mode"];
