import { useFontConsent } from "./hooks/use-font-consent";
import { SettingSwitch } from "./setting-switch";

export function FontConsentSetting() {
  const { allowed, change } = useFontConsent();
  return <SettingSwitch id="privacy.fonts" checked={allowed === true} disabled={allowed === null} onChange={(next) => void change(next)} />;
}
