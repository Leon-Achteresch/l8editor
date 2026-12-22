import { SETTINGS } from "./lib/catalogue";
import { NumberField } from "./number-field";
import { SettingRow } from "./setting-row";
import type { SettingNumberProps } from "./types/controls";

export function SettingNumber({ id, description, children, ...field }: SettingNumberProps) {
  return <SettingRow id={id} description={description} control={<NumberField {...field} label={SETTINGS[id].title} />}>{children}</SettingRow>;
}
