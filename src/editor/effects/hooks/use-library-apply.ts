import { errorMessage } from "@/lib/error-message";
import { useRef, useState } from "react";
import { hasTransformAnimation } from "../lib/has-transform-animation";
import type { LibraryApplyContext, LibraryEntry, LibraryFeedback, LibraryTarget } from "../types/effect-library";

export function useLibraryApply({ context, tree, onApplied }: LibraryApplyContext) {
  const locked = useRef(false);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<LibraryFeedback | null>(null);
  const key = context ? `${context.comp}:${context.layer}` : null;
  const currentTarget = useRef<LibraryTarget>({ key });
  if (currentTarget.current.key !== key) currentTarget.current = { key };
  const target = currentTarget.current;
  async function apply(entry: LibraryEntry) {
    if (!context || context.busy || locked.current) return;
    setFeedback(null);
    if (entry.kind === "preset" && (!tree || hasTransformAnimation(tree))) {
      setFeedback({ target, message: null, error: "Vorhandene Keyframes und Expressions bleiben erhalten. Wähle für diese Vorlage eine unanimierte Ebene." });
      return;
    }
    locked.current = true;
    setPending(true);
    try {
      const params = { comp: context.comp, layers: [context.layer] };
      const success = entry.kind === "effect"
        ? await context.execute("effect.apply", { ...params, effect: entry.id })
        : await context.execute("anim.applyBuiltinPreset", { ...params, preset: entry.id });
      if (success) {
        onApplied(entry.key);
        setFeedback({ target, message: `${entry.name} hinzugefügt. Rückgängig mit ⌘ / Ctrl + Z.`, error: null });
      } else setFeedback({ target, message: null, error: `${entry.name} konnte nicht angewendet werden.` });
    } catch (cause) {
      setFeedback({ target, message: null, error: errorMessage(cause, "Anwenden fehlgeschlagen.") });
    } finally {
      locked.current = false;
      setPending(false);
    }
  }
  return { apply, pending, message: feedback?.target === target ? feedback?.message : null, error: feedback?.target === target ? feedback?.error : null };
}
