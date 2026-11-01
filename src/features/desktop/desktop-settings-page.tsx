import { SettingsLayout } from "@/features/preferences/settings-layout";
import { AppearanceSettings } from "@/features/preferences/appearance-settings";
import { UpdateSettings } from "./update-settings";
import { NativeSettings } from "./native-settings";

export function DesktopSettingsPage() {
  return <SettingsLayout section="desktop" title="Mach L8 zu deinem Studio." description="Dein Erscheinungsbild, deine App. Alles an einem Ort.">
    <section className="preferences-appearance" aria-labelledby="appearance-title">
      <div><h2 id="appearance-title">Erscheinungsbild</h2><p>Wähle das Design für deinen Arbeitsbereich.</p></div>
      <AppearanceSettings />
    </section>
    <UpdateSettings />
    <NativeSettings />
  </SettingsLayout>;
}
