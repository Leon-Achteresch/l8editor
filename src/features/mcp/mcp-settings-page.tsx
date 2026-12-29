import { AssistantProfileLink } from "@/features/settings/assistant-profile-link";
import { McpAccessSettings } from "./mcp-access-settings";
import { McpClientSettings } from "./mcp-client-settings";
import { McpAuditSettings } from "./mcp-audit-settings";
import "./mcp.css";

export function McpSettingsPage() {
  return <>
    <AssistantProfileLink />
    <McpAccessSettings />
    <McpClientSettings />
    <McpAuditSettings />
  </>;
}
