import { useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { inspectSrt, readSrtFile } from "../lib/subtitle-import";
import { subtitleAnimationSchema } from "../lib/subtitle-animation";
import type { SubtitleAnimation, SrtPreview, SubtitleImportProps } from "../types/subtitle-import";

export function useSubtitleImport({ comp, busy, execute }: SubtitleImportProps) {
  const [animation, setAnimation] = useState<SubtitleAnimation | null>(null);
  const [text, setText] = useState("");
  const [plan, setPlan] = useState<SrtPreview | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const sequence = useRef(0);
  const locked = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; sequence.current++; }; }, []);
  const reset = () => { sequence.current++; setPlan(null); setConfirmed(false); setError(null); setMessage(null); };
  const changeText = (value: string) => { reset(); setText(value); };
  const disabled = busy || pending;
  const changeAnimation = (value: string) => {
    const parsed = subtitleAnimationSchema.safeParse(value);
    if (!parsed.success || disabled || locked.current) return;
    reset(); setAnimation(parsed.data);
  };
  return { animation, changeAnimation, text, plan, confirmed, setConfirmed, pending, error, message, disabled, changeText, discard: reset,
    loadFile: async (file?: File) => {
      if (!file || disabled || locked.current) return;
      reset(); const request = sequence.current; setPending(true);
      try { const value = await readSrtFile(file); if (mounted.current && request === sequence.current) setText(value); }
      catch (cause) { if (mounted.current && request === sequence.current) setError(errorMessage(cause, "Datei konnte nicht gelesen werden.")); }
      finally { if (mounted.current && request === sequence.current) setPending(false); }
    },
    preview: async () => {
      if (disabled || locked.current || !animation) return;
      reset(); const request = sequence.current; setPending(true);
      try {
        const result = await inspectSrt(comp.id, text, animation);
        if (mounted.current && request === sequence.current) {
          if (result.frameRate !== comp.frameRate || result.duration !== comp.duration) throw new Error("Komposition wurde geändert. Ziel erneut öffnen und prüfen.");
          setPlan(result);
        }
      } catch (cause) { if (mounted.current && request === sequence.current) setError(errorMessage(cause, "SRT-Vorschau fehlgeschlagen.")); }
      finally { if (mounted.current && request === sequence.current) setPending(false); }
    },
    apply: async () => {
      if (!plan || !confirmed || disabled || locked.current) return;
      locked.current = true; setPending(true); setConfirmed(false); setError(null); setMessage(null);
      try {
        const success = await execute("text.importSrt", { comp: comp.id, text, ...(plan.animation ? { animation: plan.animation } : {}), expectedPreview: plan, confirmImport: true });
        if (!mounted.current) return;
        setPlan(null);
        if (success) setMessage(plan.cues.length === 1 ? "1 Textebene importiert." : `${plan.cues.length} Textebenen importiert.`);
        else setError("Import nicht übernommen. Eingabe und Ziel erneut prüfen.");
      } catch (cause) {
        if (mounted.current) { setPlan(null); setError(errorMessage(cause, "Untertitelimport fehlgeschlagen.")); }
      } finally { locked.current = false; if (mounted.current) setPending(false); }
    },
  };
}
