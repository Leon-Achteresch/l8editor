import { StudioSelect } from "@/components/interaction/StudioSelect";
import { SETTINGS } from "./lib/catalogue";
import { SettingRow } from "./setting-row";
import type { SettingSelectProps } from "./types/controls";

export function SettingSelect<T extends string | number>({ value, options, onChange, disabled, ...row }: SettingSelectProps<T>) {
  return <SettingRow {...row} control={<StudioSelect aria-label={SETTINGS[row.id].title} value={value} options={options} disabled={disabled} onValueChange={(next) => {
    const option = options.find((candidate) => String(candidate.value) === next);
    if (option) onChange(option.value);
  }} />} />;
}
