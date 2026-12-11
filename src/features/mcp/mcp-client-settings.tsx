import { SettingsGroup } from "@/features/preferences/settings-group";
import { SettingsRow } from "@/features/preferences/settings-row";
import { useMcpClients } from "./hooks/use-mcp-clients";
import { McpClientRow } from "./mcp-client-row";
import { McpCommandRow } from "./mcp-command-row";

export function McpClientSettings() {
  const { clients, command, loadError, failure, pendingId, register } = useMcpClients();
  if (!clients && !loadError) return null;
  return <SettingsGroup id="mcp-clients-title" title="Clients">
    {loadError && <SettingsRow title="Clients" description={<span role="alert">{loadError}</span>} />}
    {clients?.map((client) => <McpClientRow key={client.id} client={client} busy={pendingId === client.id}
      error={failure?.id === client.id ? failure.message : null} onToggle={() => register(client.id, !client.registered)} />)}
    {command && <McpCommandRow command={command} />}
  </SettingsGroup>;
}
