import { useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { requireSavedPropertyDrafts } from "../../../keyframes/loop/lib/pending-property-draft";
import { fadeDuration } from "../lib/audio-fades";
import type { AudioFadeFormProps } from "../types/audio-fades";

export function useAudioFadeForm({ state, execute, disabled, onApplying, close }: AudioFadeFormProps) {
  const [start, setStart] = useState(String(state.fades.fadeInMs / 1000));
  const [end, setEnd] = useState(String(state.fades.fadeOutMs / 1000));
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const applying = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const fadeInMs = fadeDuration(start);
  const fadeOutMs = fadeDuration(end);
  const valid = fadeInMs !== null && fadeOutMs !== null;
  const changed = valid && (fadeInMs !== state.fades.fadeInMs || fadeOutMs !== state.fades.fadeOutMs);
  const busy = disabled || pending || state.locked;
  const requested = valid ? (fadeInMs + fadeOutMs) / 1000 : 0;
  const shortened = requested > state.duration + 1e-9;
  const scale = shortened ? state.duration / requested : 1;
  const effective = changed && valid ? [fadeInMs * scale / 1000, fadeOutMs * scale / 1000] : [state.effectiveIn, state.effectiveOut];

  async function save() {
    if (busy || !changed || applying.current || fadeInMs === null || fadeOutMs === null) return;
    applying.current = true;
    setPending(true);
    setFailure(null);
    onApplying(true);
    let saved = false;
    try {
      requireSavedPropertyDrafts();
      saved = await execute("audio.setFades", {
        target: state.target, fades: { fadeInMs, fadeOutMs },
        revision: state.revision, projectEpoch: state.projectEpoch,
      });
      if (!saved) throw new Error("Fades konnten nicht übernommen werden. Lade den aktuellen Clipzustand.");
      if (mounted.current) close();
    } catch (cause) {
      if (mounted.current) setFailure(errorMessage(cause, "Audiofades konnten nicht gespeichert werden."));
    } finally {
      if (mounted.current) onApplying(false);
      if (!saved && mounted.current) {
        applying.current = false;
        setPending(false);
      }
    }
  }

  return { start, setStart, end, setEnd, busy, changed, valid, pending, failure, shortened, effective, save };
}
