import { useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { readFontBatchPlan } from "../lib/font-batch";
import type { FontBatchMappingProps, FontBatchPlan } from "../types/font-batch";

export function useFontBatchMapping({ plan, context, onDone, onApplying }: FontBatchMappingProps) {
  const [family, setFamily] = useState("");
  const [choices, setChoices] = useState<Record<number, string>>({});
  const [preview, setPreview] = useState<FontBatchPlan | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false); const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const styles = plan.families.find(f => f.family === family)?.styles ?? [];
  const complete = !!family && plan.sources.every(s => choices[s.id] === "keep" || styles.some(style => choices[s.id] === `style:${style}`));
  const disabled = context.busy || pending;
  const reset = () => { setPreview(null); setConfirmed(false); setError(null); };
  const targets = plan.targets.map(({ comp, layer, prop }) => ({ comp, layer, prop }));
  const mapping = plan.sources.map(s => ({ source: s.id, style: choices[s.id] === "keep" ? null : (choices[s.id] ?? "").slice(6) }));
  return { family, choices, styles, preview, confirmed, setConfirmed, pending, disabled, complete, error,
    selectFamily: (value: string) => { if (disabled || lock.current) return; reset(); setFamily(value); setChoices({}); },
    selectStyle: (source: number, value: string) => { if (disabled || lock.current) return; reset(); setChoices(current => ({ ...current, [source]: value })); },
    inspect: async () => {
      if (disabled || !complete || lock.current) return;
      lock.current = true; reset(); setPending(true);
      try { const result = await readFontBatchPlan(targets, family, mapping, plan); if (mounted.current) setPreview(result); }
      catch (cause) { if (mounted.current) setError(errorMessage(cause, "Änderungsplan konnte nicht gelesen werden.")); }
      finally { lock.current = false; if (mounted.current) setPending(false); }
    },
    apply: async () => {
      if (disabled || lock.current || !preview?.mapping || !confirmed || !preview.changedDocuments) return;
      lock.current = true; onApplying(true); setPending(true); setConfirmed(false); setError(null);
      try {
        const success = await context.execute("layer.setText", { targets, targetFamily: preview.mapping.targetFamily,
          fontFamilyMap: preview.mapping.fontFamilyMap, expectedPlan: preview, confirmFontChange: true });
        if (!mounted.current) return;
        if (success) onDone(); else setError("Schriftwechsel nicht übernommen. Alle Ziele neu prüfen.");
      } catch (cause) { if (mounted.current) setError(errorMessage(cause, "Sammelwechsel fehlgeschlagen.")); }
      finally { lock.current = false; if (mounted.current) { onApplying(false); setPending(false); setPreview(null); } }
    },
  };
}
