import { useRef, useState } from "react";
import { parsePropertyDraft, propertyToDraft } from "../lib/properties";
import type { PropertyContext, PropertyValue } from "../types/properties";

export function usePropertyDraft(property: PropertyValue, context: PropertyContext) {
  const saving = useRef(false);
  const [resetRevision, setResetRevision] = useState(0);
  const [draft, setDraft] = useState(() => propertyToDraft(property.value));
  const [error, setError] = useState<string | null>(null);
  const source = JSON.stringify([context.comp, context.layer, property.path, context.time, property.value]);
  const currentSource = useRef(source);
  currentSource.current = source;
  const [draftSource, setDraftSource] = useState(source);
  // Synchronize engine edits and seeks without replacing the focused input.
  if (draftSource !== source) {
    setDraftSource(source);
    setDraft(propertyToDraft(property.value));
    setError(null);
  }
  async function save(addKey = false, nextDraft = draft) {
    if (context.busy || saving.current) return false;
    let value: unknown;
    try { value = parsePropertyDraft(property, nextDraft); }
    catch { setError("Ungültiger Wert. Bitte den Datentyp und alle Zahlen prüfen."); return false; }
    saving.current = true;
    setError(null);
    try {
      const saved = await context.execute(addKey ? "prop.addKey" : "prop.set", {
        comp: context.comp, layer: context.layer, path: property.path,
        time: context.time, timeBase: "comp", value,
      });
      if (!saved && currentSource.current === source) setError("Wert konnte nicht übernommen werden.");
      return saved;
    } catch (cause) {
      if (currentSource.current === source) setError(cause instanceof Error ? cause.message : "Wert konnte nicht übernommen werden.");
      return false;
    } finally { saving.current = false; }
  }
  const reset = () => { setDraft(propertyToDraft(property.value)); setError(null); setResetRevision((revision) => revision + 1); };
  return { draft, setDraft, error, save, reset, resetRevision };
}
