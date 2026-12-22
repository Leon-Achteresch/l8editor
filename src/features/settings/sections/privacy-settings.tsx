import { Button } from "@/components/ui/button";
import { SettingsGroup } from "@/features/preferences/settings-group";
import { SettingRow } from "../setting-row";
import { useRecentHistory } from "../hooks/use-recent-history";

export function PrivacySettings() {
  const { count, clear } = useRecentHistory();
  return <SettingsGroup title="Verlauf">
    <SettingRow id="privacy.recent" description={`${count === 1 ? "1 Projekt" : `${count} Projekte`} in der Liste. Sie liegt nur auf diesem Gerät.`}
      control={<Button variant="secondary" size="sm" disabled={!count} onClick={() => void clear()}>Liste leeren</Button>} />
  </SettingsGroup>;
}
