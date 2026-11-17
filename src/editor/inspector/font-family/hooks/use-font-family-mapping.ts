import { useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import type { FontFamilyMappingProps } from "../types/font-family";

export function useFontFamilyMapping({ plan, context }: FontFamilyMappingProps) {
  const [family, setFamily] = useState("");
  const [choices, setChoices] = useState<Record<number, string>>({});
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const locked = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const styles = plan.families.find(item => item.family === family)?.styles ?? [];
  const complete = Boolean(family) && plan.sources.every(source => styles.includes(choices[source.id] ?? ""));
  const disabled = context.busy || pending;
  return { family, choices, confirmed, setConfirmed, pending, error, message, styles, complete, disabled,
    selectFamily: (value: string) => { setFamily(value); setChoices({}); setConfirmed(false); setError(null); setMessage(null); },
    selectStyle: (id: number, value: string) => { setChoices(current => ({ ...current, [id]: value })); setConfirmed(false); setError(null); setMessage(null); },
    apply: async () => {
      if (!complete || !confirmed || disabled || locked.current) return;
      locked.current = true; setPending(true); setError(null); setMessage(null); setConfirmed(false);
      try {
        const success = await context.execute("layer.setText", { comp: plan.comp, layer: plan.layer, prop: plan.prop, expectedRevision: plan.revision,
          targetFamily: family, fontFamilyMap: plan.sources.map(source => ({ source: source.id, style: choices[source.id] })), confirmFontChange: true });
        if (!mounted.current) return;
        if (success) setMessage("Schriftzuordnung übernommen. Rückgängig über Undo.");
        else setError("Schriftwechsel nicht übernommen. Auswahl erneut prüfen und bestätigen.");
      } catch (cause) { if (mounted.current) setError(errorMessage(cause, "Schriftwechsel fehlgeschlagen.")); }
      finally { locked.current = false; if (mounted.current) setPending(false); }
    },
  };
}
