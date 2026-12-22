import { Button } from "@/components/ui/button";
import { SettingsGroup } from "@/features/preferences/settings-group";
import { SettingsRow } from "@/features/preferences/settings-row";
import { errorMessage } from "@/lib/error-message";
import { useEngineSettings } from "./hooks/use-engine-settings";
import type { EngineSettingsGateProps } from "./types/controls";

export function EngineSettingsGate({ title, children }: EngineSettingsGateProps) {
  const { desktop, settings, error, retry, change } = useEngineSettings();
  if (settings) return children({ settings, change });
  return <SettingsGroup title={title}>
    {!desktop ? <SettingsRow title="In der Desktop-App verfügbar." />
      : error ? <SettingsRow title="Einstellungen konnten nicht geladen werden." description={<span role="alert">{errorMessage(error, "Unbekannter Fehler.")}</span>}
        control={<Button variant="secondary" size="sm" onClick={() => void retry()}>Erneut versuchen</Button>} />
      : <SettingsRow title="Wird geladen …" />}
  </SettingsGroup>;
}
