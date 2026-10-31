import { useState } from "react";
import { parsePropertyDraft, propertyToDraft } from "../lib/properties";
import type { PropertyContext, PropertyValue } from "../types/properties";

export function usePropertyDraft(property: PropertyValue, context: PropertyContext) {
  const [draft, setDraft] = useState(() => propertyToDraft(property.value));
  const [error, setError] = useState<string | null>(null);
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
