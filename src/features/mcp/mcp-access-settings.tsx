import { Switch } from "@/components/ui/switch";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { SettingsGroup } from "@/features/preferences/settings-group";
import { SettingsRow } from "@/features/preferences/settings-row";
import { SettingRow } from "@/features/settings/setting-row";
import { useMcpSettings } from "./hooks/use-mcp-settings";
import { mcpSettingsSchema } from "./lib/mcp-settings";

const MODE_OPTIONS = [{ value: "read", label: "Nur lesen" }, { value: "edit", label: "Bearbeiten" }] as const;
const MODE_HINTS = { read: "Clients lesen nur.", edit: "Clients bearbeiten; riskante Schritte fragen nach." } as const;

export function McpAccessSettings() {
  const { settings, isPending, loadError, saveError, saving, save } = useMcpSettings();
  if (!settings) {
    const status = loadError ? <span role="alert">{loadError}</span> : isPending ? "Wird geladen …" : "In der Desktop-App verfügbar.";
    return <SettingsGroup title="Zugang"><SettingRow id="mcp.access" description={status} /></SettingsGroup>;
  }
  return <SettingsGroup title="Zugang">
    <SettingRow id="mcp.access" description="Lokale KI-Clients greifen auf das offene Projekt zu."
      control={<Switch checked={settings.enabled} disabled={saving} aria-label="MCP-Server" onCheckedChange={(enabled) => save({ ...settings, enabled })} />}>
      {saveError && <p role="alert">{saveError}</p>}
    </SettingRow>
    <SettingsRow title="Modus" description={MODE_HINTS[settings.mode]}
      control={<StudioSelect aria-label="Modus" options={MODE_OPTIONS} value={settings.mode} disabled={saving} onValueChange={(next) => {
        const mode = mcpSettingsSchema.shape.mode.safeParse(next);
        if (mode.success) save({ ...settings, mode: mode.data });
      }} />} />
  </SettingsGroup>;
}
