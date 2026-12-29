import { Switch } from "@/components/ui/switch";
import { SETTINGS } from "./lib/catalogue";
import { SettingRow } from "./setting-row";
import type { SettingSwitchProps } from "./types/controls";

export function SettingSwitch({ checked, onChange, disabled, ...row }: SettingSwitchProps) {
  return <SettingRow {...row} control={<Switch aria-label={SETTINGS[row.id].title} checked={checked} disabled={disabled} onCheckedChange={onChange} />} />;
}
