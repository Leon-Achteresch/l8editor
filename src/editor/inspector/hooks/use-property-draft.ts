import { errorMessage } from "@/lib/error-message";
import { useContext, useRef, useState } from "react";
import { EditorActivityContext } from "../../lib/editor-activity-context";
import { parsePropertyDraft, propertyDraft } from "../lib/properties";
import type { SetStateAction } from "react";
import type { PropertyContext, PropertyValue } from "../types/properties";

export function usePropertyDraft(property: PropertyValue, context: PropertyContext) {
  const running = useContext(EditorActivityContext);
  const saving = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [resetRevision, setResetRevision] = useState(0);
  const [draft, setDraft] = useState(() => propertyDraft(property));
  const [error, setError] = useState<string | null>(null);
  const source = JSON.stringify([context.comp, context.layer, property.path, context.time, property.value, property.document]);
  const currentSource = useRef({ source });
  if (currentSource.current.source !== source) currentSource.current = { source };
  const contextToken = currentSource.current;
  const committed = useRef(new WeakMap<object, string>());
  const [draftSource, setDraftSource] = useState(source);
  // Synchronize engine edits and seeks without replacing the focused input.
  if (draftSource !== source) {
    setDraftSource(source);
    setDraft(propertyDraft(property));
    setError(null);
  }
  const lockedByOthers = () => context.busy && (context.locked === true || !(running.get() || context.refreshing));
  const unsaved = draft !== propertyDraft(property) && committed.current.get(contextToken) !== draft;
  const locked = submitting || lockedByOthers() || (context.busy && !unsaved);
  const edit = (next: SetStateAction<string>) => { if (!locked) setDraft(next); };
  async function save(addKey = false, nextDraft = draft) {
    if (!addKey && (nextDraft === propertyDraft(property) || committed.current.get(contextToken) === nextDraft)) { setError(null); return true; }
    if (lockedByOthers() || saving.current) return false;
    let value: unknown;
    try { value = parsePropertyDraft(property, nextDraft); }
    catch { setError("Ungültiger Wert. Bitte den Datentyp und alle Zahlen prüfen."); return false; }
    saving.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const saved = await context.execute(addKey ? "prop.addKey" : "prop.set", {
        comp: context.comp, layer: context.layer, path: property.path,
        time: context.time, timeBase: "comp", value,
      });
      if (currentSource.current === contextToken) {
        if (saved) committed.current.set(contextToken, nextDraft);
        else setError("Wert konnte nicht übernommen werden.");
      }
      return saved;
    } catch (cause) {
      if (currentSource.current === contextToken) setError(errorMessage(cause, "Wert konnte nicht übernommen werden."));
      return false;
    } finally { saving.current = false; setSubmitting(false); }
  }
  const reset = () => { setDraft(propertyDraft(property)); setError(null); setResetRevision((revision) => revision + 1); };
  return { draft, setDraft: edit, locked, error, save, reset, resetRevision };
}
