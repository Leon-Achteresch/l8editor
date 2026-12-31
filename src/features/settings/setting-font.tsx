import { useState } from "react";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Input } from "@/components/ui/input";
import { SETTINGS } from "./lib/catalogue";
import { isFontInstalled } from "./lib/installed-font";
import { SettingRow } from "./setting-row";
import type { SettingFontProps } from "./types/controls";

const OWN = "own";

export function SettingFont({ value, options, onChange, ...row }: SettingFontProps) {
  const listed = options.some((option) => option.value === value);
  const [own, setOwn] = useState(!listed);
  const [name, setName] = useState(listed ? "" : value);
  const { title } = SETTINGS[row.id];
  const missing = own && name.trim() !== "" && !isFontInstalled(name);
  return <SettingRow {...row} control={<StudioSelect aria-label={title} value={own ? OWN : value} options={[...options, { value: OWN, label: "Andere …" }]} onValueChange={(next) => {
    setOwn(next === OWN);
    onChange(next === OWN ? name.trim() : next);
  }} />}>
    {own && <div className="setting-font-own">
      <Input aria-label={`${title}: Name`} placeholder="Name einer installierten Schrift" value={name} maxLength={200} autoFocus={!name} onChange={(event) => { setName(event.target.value); onChange(event.target.value.trim()); }} />
      {missing && <p role="status">Diese Schrift ist nicht installiert.</p>}
    </div>}
  </SettingRow>;
}
