import { BackendIndicator } from "@/convex/backend-indicator";
import { UpdateSettings } from "./update-settings";
import { NativeSettings } from "./native-settings";

export function DesktopSettingsPage() {
  return <section className="desktop-settings-page" aria-labelledby="desktop-settings-title">
    <a href="#/">Zurück zum Editor</a>
    <header><p>Einstellungen</p><h1 id="desktop-settings-title">App & Updates</h1></header>
    <UpdateSettings />
    <section className="desktop-settings" aria-labelledby="desktop-backend-title"><h2 id="desktop-backend-title">Convex</h2><BackendIndicator /></section>
    <NativeSettings />
  </section>;
}
