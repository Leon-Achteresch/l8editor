import { errorMessage } from "@/lib/error-message";
import { useRef, useState } from "react";
import { COMPOSITION_FORMATS, invalidCompositionFields, COMPOSITION_SETTING_FIELDS, compositionSettingsChanges, compositionSettingsDraft } from "../lib/composition-settings";
import type { CompositionSettingsDraft, CompositionSettingsFormProps } from "../types/composition-settings";

export function useCompositionSettings({ comp, busy, execute }: CompositionSettingsFormProps) {
  const saving = useRef(false);
  const source = JSON.stringify([comp.id, compositionSettingsDraft(comp)]);
  const activeComp = useRef({ source });
  if (activeComp.current.source !== source) activeComp.current = { source };
  const contextToken = activeComp.current;
  const committed = useRef(new WeakMap<object, string>());
  const [draft, setDraft] = useState(() => compositionSettingsDraft(comp));
  const [draftSource, setDraftSource] = useState(source);
  const [error, setError] = useState<string | null>(null);
  if (draftSource !== source) {
    setDraftSource(source);
    setDraft(compositionSettingsDraft(comp));
    setError(null);
  }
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
    if (!dirty || committed.current.get(contextToken) === JSON.stringify(draft)) return true;
    if (busy || saving.current) return false;
    saving.current = true;
    setError(null);
    try {
      const changes = compositionSettingsChanges(draft, comp);
      if (!Object.keys(changes).length) return true;
      const saved = await execute("comp.settings", { comp: comp.id, ...changes });
      if (activeComp.current === contextToken) {
        if (saved) committed.current.set(contextToken, JSON.stringify(draft));
        else setError("Einstellungen konnten nicht übernommen werden.");
      }
      return saved;
    } catch (cause) {
      if (activeComp.current === contextToken) setError(errorMessage(cause, "Einstellungen konnten nicht übernommen werden."));
      return false;
    } finally { saving.current = false; }
  }
  const invalid = error ? invalidCompositionFields(draft) : [];
  return { draft, invalid, dirty, error, format, change, changeFormat, save };
}
