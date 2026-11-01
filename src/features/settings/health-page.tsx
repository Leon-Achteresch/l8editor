import { BackendIndicator } from "@/convex/backend-indicator";
import { SettingsLayout } from "@/features/preferences/settings-layout";
import { SettingsGroup } from "@/features/preferences/settings-group";
import { SettingsRow } from "@/features/preferences/settings-row";
import { RuntimeStatus } from "./runtime-status";

export function HealthPage() {
  return <SettingsLayout section="health" title="Systemstatus" description="Verbindungen und Laufzeitumgebung.">
    <SettingsGroup id="convex-health-title" title="Verbindung">
      <SettingsRow title="Convex-Backend" description={<BackendIndicator />} />
    </SettingsGroup>
    <RuntimeStatus />
  </SettingsLayout>;
}
