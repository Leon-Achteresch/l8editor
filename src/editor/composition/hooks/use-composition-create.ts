import { errorMessage } from "@/lib/error-message";
import { useRef, useState } from "react";
import { compositionDefaults } from "../lib/composition-defaults";
import { COMPOSITION_FORMATS, invalidCompositionFields, parseCompositionSettings } from "../lib/composition-settings";
import type { CompositionSettingsDraft } from "../types/composition-settings";
import type { CompositionCreateDialogProps } from "../types/composition-create";

export function useCompositionCreate({ execute, onClose }: CompositionCreateDialogProps) {
  const creating = useRef(false);
  const [{ background, ...defaults }] = useState(compositionDefaults);
  const [draft, setDraft] = useState<CompositionSettingsDraft>({ name: "Neue Komposition", width: String(defaults.width), height: String(defaults.height),
    frameRate: String(defaults.frameRate), duration: String(defaults.duration) });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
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
  async function create() {
    if (creating.current) return;
    setError(null);
    try {
      const params = parseCompositionSettings(draft);
      creating.current = true;
      setPending(true);
      if (await execute("comp.new", { ...params, ...(background && { background }) })) onClose();
      else setError("Komposition konnte nicht erstellt werden. Bitte erneut versuchen.");
    } catch (cause) {
      setError(errorMessage(cause, "Komposition konnte nicht erstellt werden."));
    } finally { creating.current = false; setPending(false); }
  }
  const invalid = error ? invalidCompositionFields(draft) : [];
  return { draft, invalid, format, change, changeFormat, error, pending, create };
}
