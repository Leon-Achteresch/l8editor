import { SETTINGS } from "./lib/catalogue";
import { LENGTH_OPTIONS } from "./lib/setting-options";
import { NumberField } from "./number-field";
import { SettingSelect } from "./setting-select";
import type { SettingLengthProps } from "./types/controls";

export function SettingLength({ id, fixed, seconds, onFixed, onSeconds }: SettingLengthProps) {
  return <SettingSelect id={id} value={fixed ? "seconds" : "comp"} options={LENGTH_OPTIONS} onChange={(value) => onFixed(value === "seconds")}>
    {fixed && <NumberField label={SETTINGS[id].title} unit="s" min={0.1} max={3_600} step={0.1} value={seconds} onChange={onSeconds} />}
  </SettingSelect>;
}
