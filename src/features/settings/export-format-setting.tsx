import { Button } from "@/components/ui/button";
import { EXPORT_FORMATS } from "@/editor/export/lib/export-settings";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { SettingRow } from "./setting-row";

export function ExportFormatSetting() {
  const formats = useEditorSettings((state) => state.export.formats);
  const change = useEditorSettings((state) => state.change);
  const toggle = (id: (typeof formats)[number]) => {
    const next = formats.includes(id) ? formats.filter((format) => format !== id) : [...formats, id];
    if (next.length) change("export", { formats: next });
  };
  return <SettingRow id="export.formats"><div className="setting-choices" role="group" aria-label="Formate">
    {EXPORT_FORMATS.map(({ id, label }) => {
      const selected = formats.includes(id);
      return <Button key={id} variant={selected ? "default" : "outline"} size="sm" aria-pressed={selected} aria-disabled={selected && formats.length === 1}
        onClick={() => toggle(id)}>{label}</Button>;
    })}
  </div></SettingRow>;
}
