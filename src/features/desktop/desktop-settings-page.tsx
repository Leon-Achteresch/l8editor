import { SettingsLayout } from "@/features/preferences/settings-layout";
import { SettingsGroup } from "@/features/preferences/settings-group";
import { SettingsRow } from "@/features/preferences/settings-row";
import { AppearanceSettings } from "@/features/preferences/appearance-settings";
import { UpdateSettings } from "./update-settings";
import { NativeSettings } from "./native-settings";

export function DesktopSettingsPage() {
  return <SettingsLayout section="desktop" title="App & Updates" description="Darstellung, Version und Desktop-Funktionen.">
    <SettingsGroup id="appearance-title" title="Darstellung">
      <SettingsRow title="Erscheinungsbild" description="Hell, dunkel oder wie das System." control={<AppearanceSettings />} />
    </SettingsGroup>
    <UpdateSettings />
    <NativeSettings />
  </SettingsLayout>;
}
