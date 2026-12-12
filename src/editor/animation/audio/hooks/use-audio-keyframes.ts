import { useState } from "react";
import { AUDIO_KEYFRAMES_COMMAND, AUDIO_TARGETS, audioKeyframesParams, compHasAudio, DEFAULT_STRENGTH, parseStrength } from "../lib/audio-keyframes";
import type { AudioKeyframesDialogProps, AudioKeyframesTarget } from "../types/audio-keyframes";

export function useAudioKeyframes({ comp, selectedLayers, execute, onOpenChange }: AudioKeyframesDialogProps) {
  const layer = selectedLayers.length === 1 ? comp?.layers.find((item) => item.id === selectedLayers[0]) ?? null : null;
  const [target, setTarget] = useState<AudioKeyframesTarget>(layer ? "transform/scale" : "none");
  const [strength, setStrength] = useState(DEFAULT_STRENGTH);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const hasAudio = compHasAudio(comp);
  const amount = parseStrength(strength);
  const bound = target !== "none" && layer !== null;
  const ready = Boolean(comp) && hasAudio && !pending && (!bound || amount !== null);

  const chooseTarget = (value: string) => setTarget(AUDIO_TARGETS.find((option) => option.value === value)?.value ?? "none");

  const run = async () => {
    if (!comp || !ready) return;
    setPending(true);
    setFailed(false);
    const ok = await execute(AUDIO_KEYFRAMES_COMMAND, audioKeyframesParams(comp.id, layer?.id ?? null, target, amount ?? 1));
    setPending(false);
    if (ok) onOpenChange(false);
    else setFailed(true);
  };

  return { layer, target, chooseTarget, strength, setStrength, pending, failed, hasAudio, bound, ready, run };
}
