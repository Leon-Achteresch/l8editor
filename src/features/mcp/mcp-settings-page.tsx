import { SettingsLayout } from "@/features/preferences/settings-layout";
import { McpAccessSettings } from "./mcp-access-settings";
import { McpClientSettings } from "./mcp-client-settings";
import { McpAuditSettings } from "./mcp-audit-settings";
import "./mcp.css";

export function McpSettingsPage() {
  return <SettingsLayout section="mcp" title="MCP" description="Zugriff lokaler KI-Clients auf l8editor.">
    <McpAccessSettings />
    <McpClientSettings />
    <McpAuditSettings />
  </SettingsLayout>;
}
