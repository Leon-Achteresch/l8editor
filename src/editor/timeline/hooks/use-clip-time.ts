import { useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { clipTempo, SOURCE_LAYER_TYPES, stretchForTempo, tempoDuration, tempoError } from "../lib/clip-tempo";
import type { TimelineClipTimeProps } from "../types/clip-time";

const FAILED = "Zeitänderung fehlgeschlagen.";

export function useClipTime({ clip, comp, execute, disabled }: TimelineClipTimeProps) {
  const current = clipTempo(clip.stretch);
  const [source, setSource] = useState(current);
  const [tempo, setTempo] = useState(current);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (source !== current) {
    setSource(current);
    setTempo(current);
    setError(null);
  }
  const dirty = tempo !== current;
  const validation = dirty ? tempoError(tempo) : null;
  const preview = dirty && !validation ? tempoDuration(clip.out - clip.in, clip.stretch, tempo) : null;
  const locked = disabled || pending;
  const hasSource = SOURCE_LAYER_TYPES.has(clip.type) && !clip.audioOnly;
  async function run(command: string, params: Record<string, unknown> = {}) {
    if (locked) return;
    setPending(true);
    setError(null);
    try {
      if (!await execute(command, { comp, layers: [clip.id], ...params })) setError(FAILED);
    } catch (cause) {
      setError(errorMessage(cause, FAILED));
    } finally {
      setPending(false);
    }
  }
  const applyTempo = () => {
    if (!dirty || validation) return Promise.resolve();
    return run("layer.timeStretch", { percent: stretchForTempo(tempo, clip.stretch), hold: "in" });
  };
  return {
    tempo, setTempo, preview, validation, error, locked, hasSource, reversed: clip.stretch < 0,
    applyTempo,
    reverse: () => run("layer.timeReverse"),
    freeze: () => run("layer.freezeFrame"),
  };
}
