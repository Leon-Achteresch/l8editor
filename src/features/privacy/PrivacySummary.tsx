import { SettingsGroup } from "@/features/preferences/settings-group";
import { PRIVACY_SUMMARY } from "./lib/privacy-summary";

export function PrivacySummary() {
  return <SettingsGroup title="Kurz gesagt">
    <ul className="privacy-summary">{PRIVACY_SUMMARY.map((point) => <li key={point}>{point}</li>)}</ul>
  </SettingsGroup>;
}
