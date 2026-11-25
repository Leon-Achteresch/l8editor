import { SettingsLayout } from "@/features/preferences/settings-layout";
import { RuntimeStatus } from "./runtime-status";

export function HealthPage() {
  return <SettingsLayout section="health" title="Systemstatus" description="Laufzeitumgebung.">
    <RuntimeStatus />
  </SettingsLayout>;
}
