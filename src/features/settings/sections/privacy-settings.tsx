import { isTauri } from "@tauri-apps/api/core";
import { Button } from "@/components/ui/button";
import { SettingsGroup } from "@/features/preferences/settings-group";
import { ConnectionRow } from "@/features/privacy/ConnectionRow";
import { PrivacySummary } from "@/features/privacy/PrivacySummary";
import { CONNECTIONS } from "@/features/privacy/lib/connections";
import { ConsentSetting } from "../consent-setting";
import { SettingRow } from "../setting-row";
import { useRecentHistory } from "../hooks/use-recent-history";
import "@/features/privacy/privacy.css";

export function PrivacySettings() {
  const { count, clear } = useRecentHistory();
  return <>
    <PrivacySummary />
    <SettingsGroup title="Was deinen Rechner verlässt">
      <SettingRow id="privacy.connections" />
      {CONNECTIONS.map((connection) => <ConnectionRow key={connection.id} connection={connection} />)}
      {isTauri() && <><ConsentSetting topic="skills" /><ConsentSetting topic="fonts" /></>}
    </SettingsGroup>
    <SettingsGroup title="Was auf deinem Rechner liegt">
      <SettingRow id="privacy.files" />
      <SettingRow id="privacy.keys" />
      <SettingRow id="privacy.recent" description={`${count === 1 ? "1 Projekt" : `${count} Projekte`} in der Liste. Sie liegt nur auf diesem Gerät.`}
        control={<Button variant="secondary" size="sm" disabled={!count} onClick={() => void clear()}>Liste leeren</Button>} />
    </SettingsGroup>
  </>;
}
