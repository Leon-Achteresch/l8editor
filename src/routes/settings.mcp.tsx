import { createFileRoute } from "@tanstack/react-router";
import { McpSettingsPage } from "@/features/mcp/mcp-settings-page";

export const Route = createFileRoute("/settings/mcp")({ component: McpSettingsPage });
