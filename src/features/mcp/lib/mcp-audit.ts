import { invoke, isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import type { McpAuditEntry } from "../types/mcp-audit";

export const mcpAuditEntrySchema = z.object({
  time: z.number(),
  tool: z.string(),
  tier: z.enum(["read", "edit", "confirm"]).nullable(),
  outcome: z.enum(["ok", "failed", "declined", "read_only", "unavailable"]),
});

export async function readMcpAudit(): Promise<McpAuditEntry[] | null> {
  if (!isTauri()) return null;
  return z.array(mcpAuditEntrySchema).parse(await invoke<unknown>("mcp_audit"));
}

export async function clearMcpAudit() {
  await invoke("mcp_clear_audit");
}
