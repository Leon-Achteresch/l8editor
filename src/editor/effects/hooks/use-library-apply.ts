import { engineCall } from "../../lib/engine";
import { effectPresetContextSchema } from "../lib/effect-values";
import { errorMessage } from "@/lib/error-message";
import { useCallback, useEffect, useRef, useState } from "react";
import { hasTransformAnimation } from "../lib/has-transform-animation";
import type { LibraryApplyContext, LibraryEntry, LibraryFeedback, LibraryTarget } from "../types/effect-library";

export function useLibraryApply({ context, tree, onApplied }: LibraryApplyContext) {
  const locked = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<LibraryFeedback | null>(null);
  const key = context ? `${context.projectGeneration ?? 0}:${context.comp}:${context.layer}` : null;
  const currentTarget = useRef<LibraryTarget>({ key });
  if (currentTarget.current.key !== key) currentTarget.current = { key };
  const target = currentTarget.current;
  const latest = useRef({ context, tree });
  latest.current = { context, tree };
  const apply = useCallback(async (entry: LibraryEntry) => {
    const { context, tree } = latest.current;
    const target = currentTarget.current;
    if (!context || context.busy || locked.current || entry.error) return;
    setFeedback(null);
    if (entry.kind === "preset" && (!tree || hasTransformAnimation(tree))) {
      setFeedback({ target, message: null, error: "Vorhandene Keyframes und Expressions bleiben erhalten. Wähle für diese Vorlage eine unanimierte Ebene." });
      return;
    }
    locked.current = true;
    setPending(true);
    try {
      const params = { comp: context.comp, layers: [context.layer] };
      let revision: number | undefined;
      if (entry.kind === "effectValues") {
        const destination = effectPresetContextSchema.parse(await engineCall("anim.effectPresetContext", { comp: context.comp, layer: context.layer }));
        if (!mounted.current || currentTarget.current !== target) return;
        if (destination.comp !== context.comp || destination.layer !== context.layer || destination.effect !== null) throw new Error("Zielebene ist nicht mehr aktuell.");
        revision = destination.revision;
      }
      const success = entry.kind === "effectValues"
        ? await context.execute("anim.applyPreset", { ...params, path: entry.id, effectValuesOnly: true, expectedRevision: revision })
        : entry.kind === "effect"
        ? await context.execute("effect.apply", { ...params, effect: entry.id })
        : await context.execute("anim.applyBuiltinPreset", { ...params, preset: entry.id });
      if (success && (entry.kind !== "effectValues" || (mounted.current && currentTarget.current === target))) onApplied(entry.key);
      if (!mounted.current || currentTarget.current !== target) return;
      if (success) {
        setFeedback({ target, message: `${entry.name} hinzugefügt. Rückgängig mit ⌘ / Ctrl + Z.`, error: null });
      } else setFeedback({ target, message: null, error: `${entry.name} konnte nicht angewendet werden.` });
    } catch (cause) {
      setFeedback({ target, message: null, error: errorMessage(cause, "Anwenden fehlgeschlagen.") });
    } finally {
      locked.current = false;
      setPending(false);
    }
  }, [onApplied]);
  return { apply, pending, message: feedback?.target === target ? feedback?.message : null, error: feedback?.target === target ? feedback?.error : null };
}
