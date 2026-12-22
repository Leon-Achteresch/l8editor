import { useContext, useEffect, useRef } from "react";
import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { SettingsRow } from "@/features/preferences/settings-row";
import { FocusedSettingContext } from "./lib/focused-setting-context";
import { SETTINGS } from "./lib/catalogue";
import type { SettingRowProps } from "./types/controls";
import type { SettingText } from "./types/setting";

export function SettingRow({ id, description, control, children }: SettingRowProps) {
  const row = useRef<HTMLDivElement>(null);
  const focused = useContext(FocusedSettingContext) === id;
  const setting: SettingText = SETTINGS[id];
  useEffect(() => {
    if (!focused) return;
    row.current?.scrollIntoView({ block: "center" });
    row.current?.querySelector<HTMLElement>("button:not(:disabled), input:not(:disabled), a[href]")?.focus({ preventScroll: true });
  }, [focused]);
  return <SettingsRow ref={row} highlighted={focused} title={<GlossaryTerm>{setting.title}</GlossaryTerm>} description={description ?? setting.description} control={control}>{children}</SettingsRow>;
}
