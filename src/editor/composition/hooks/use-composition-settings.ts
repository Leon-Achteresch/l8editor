import { useState } from "react";
import { COMPOSITION_FORMATS, COMPOSITION_SETTING_FIELDS, compositionSettingsChanges, compositionSettingsDraft } from "../lib/composition-settings";
import type { CompositionSettingsDraft, CompositionSettingsFormProps } from "../types/composition-settings";

export function useCompositionSettings({ comp, execute }: CompositionSettingsFormProps) {
  const [draft, setDraft] = useState(() => compositionSettingsDraft(comp));
  const [error, setError] = useState<string | null>(null);
  const initial = compositionSettingsDraft(comp);
  const dirty = COMPOSITION_SETTING_FIELDS.some((field) => draft[field] !== initial[field]);
  const format = COMPOSITION_FORMATS.find((item) => String(item.width) === draft.width && String(item.height) === draft.height)?.value ?? "custom";
  function change(field: keyof CompositionSettingsDraft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    setError(null);
  }
  function changeFormat(value: string) {
    const preset = COMPOSITION_FORMATS.find((item) => item.value === value);
    if (!preset) return;
    setDraft((current) => ({ ...current, width: String(preset.width), height: String(preset.height) }));
    setError(null);
  }
  async function save() {
    setError(null);
    try {
      const changes = compositionSettingsChanges(draft, comp);
      if (!Object.keys(changes).length) return;
      if (!await execute("comp.settings", { comp: comp.id, ...changes })) setError("Einstellungen konnten nicht übernommen werden.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Einstellungen konnten nicht übernommen werden.");
    }
  }
  return { draft, dirty, error, format, change, changeFormat, save };
}
