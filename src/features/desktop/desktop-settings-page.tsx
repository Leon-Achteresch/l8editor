import { SettingsLayout } from "@/features/preferences/settings-layout";
import { SettingsGroup } from "@/features/preferences/settings-group";
import { ExplainTermsSetting } from "@/features/preferences/explain-terms-setting";
import { AppearanceSettings } from "@/features/preferences/appearance-settings";
import { UpdateSettings } from "./update-settings";
import { NativeSettings } from "./native-settings";

export function DesktopSettingsPage() {
  return <SettingsLayout section="desktop" title="App & Updates" description="Darstellung, Version und Desktop-Funktionen.">
    <SettingsGroup id="appearance-title" title="Darstellung">
      <AppearanceSettings layout="previews" />
      <ExplainTermsSetting />
    </SettingsGroup>
    <UpdateSettings />
    <NativeSettings />
  </SettingsLayout>;
}
