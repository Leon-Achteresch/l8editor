import { invoke, isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import type { McpClient } from "../types/mcp-client";

export const mcpClientSchema = z.object({
  id: z.string(), name: z.string(), configPath: z.string(), installed: z.boolean(), registered: z.boolean(),
});

export async function readMcpClients(): Promise<McpClient[] | null> {
  if (!isTauri()) return null;
  return z.array(mcpClientSchema).parse(await invoke<unknown>("mcp_clients"));
}

export async function registerMcpClient(id: string, on: boolean): Promise<McpClient[]> {
  return z.array(mcpClientSchema).parse(await invoke<unknown>("mcp_register_client", { id, on }));
}

export async function readMcpServerCommand(): Promise<string | null> {
  if (!isTauri()) return null;
  return z.string().parse(await invoke<unknown>("mcp_server_command"));
}
