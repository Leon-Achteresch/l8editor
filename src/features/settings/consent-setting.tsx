import { useConsent } from "./hooks/use-consent";
import { SettingSwitch } from "./setting-switch";
import type { ConsentSettingProps } from "./types/controls";

export function ConsentSetting({ topic }: ConsentSettingProps) {
  const { allowed, change } = useConsent(topic);
  return <SettingSwitch id={`privacy.${topic}`} checked={allowed === true} disabled={allowed === null} onChange={(next) => void change(next)} />;
}
