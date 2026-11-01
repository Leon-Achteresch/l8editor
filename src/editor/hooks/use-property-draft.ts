import { useState } from "react";
import { parsePropertyDraft, propertyToDraft } from "../lib/properties";
import type { PropertyContext, PropertyValue } from "../types/properties";

export function usePropertyDraft(property: PropertyValue, context: PropertyContext) {
  const [draft, setDraft] = useState(() => propertyToDraft(property.value));
  const [error, setError] = useState<string | null>(null);
  const [draftTime, setDraftTime] = useState(context.time);
  // Reset edits on a seek while keeping the field's inputs and keyframe controls
  // mounted. Effects would first paint a stale draft at the new playhead.
  if (draftTime !== context.time) {
    setDraftTime(context.time);
    setDraft(propertyToDraft(property.value));
    setError(null);
  }
  async function save(addKey = false) {
    setError(null);
    try {
      const value = parsePropertyDraft(property, draft);
      return await context.execute(addKey ? "prop.addKey" : "prop.set", {
        comp: context.comp, layer: context.layer, path: property.path,
        time: context.time, timeBase: "comp", value,
      });
    } catch {
      setError("Ungültiger Wert. Bitte den Datentyp und alle Zahlen prüfen.");
      return false;
    }
  }
  return { draft, setDraft, error, save };
}
