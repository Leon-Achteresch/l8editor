import { invoke, isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import type { McpSettings } from "../types/mcp-settings";

export const mcpSettingsSchema = z.object({ enabled: z.boolean(), mode: z.enum(["read", "edit"]) });

export async function readMcpSettings(): Promise<McpSettings | null> {
  if (!isTauri()) return null;
  return mcpSettingsSchema.parse(await invoke<unknown>("mcp_settings"));
}

export async function saveMcpSettings(settings: McpSettings) {
  await invoke("mcp_set_settings", { settings });
}
