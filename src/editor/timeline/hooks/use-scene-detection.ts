import { errorMessage } from "@/lib/error-message";
import { useState } from "react";
import { z } from "zod";
import { engineCall } from "../../lib/engine";
import { sceneDetectionSplitBatch } from "../lib/scene-detection-batch";
import type { SceneDetectionMode, SceneDetectionStateProps } from "../types/scene-detection";

const detectionSchema = z.object({ cuts: z.array(z.number().finite()), layers: z.array(z.number().int()) });
const DETECTION_ERROR = "Szenenerkennung fehlgeschlagen.";

export function useSceneDetection({ comp, layer, busy, execute, onClose }: SceneDetectionStateProps) {
  const [threshold, setThreshold] = useState(0.25);
  const [mode, setMode] = useState<SceneDetectionMode>("markers");
  const [cuts, setCuts] = useState<number[] | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = detecting || applying;

  const reset = () => {
    setThreshold(0.25);
    setMode("markers");
    setCuts(null);
    setError(null);
  };

  const detect = async () => {
    setDetecting(true);
    setCuts(null);
    setError(null);
    try {
      const result = detectionSchema.parse(await engineCall("layer.sceneEditDetection", {
        comp: comp.id, layer: layer.id, mode: "detect", threshold, wait: true,
      }));
      setCuts(result.cuts);
    } catch (cause) {
      setError(errorMessage(cause, DETECTION_ERROR));
    } finally {
      setDetecting(false);
    }
  };

  const apply = async () => {
    if (!cuts?.length || busy || pending) return;
    setApplying(true);
    setError(null);
    try {
      const success = mode === "split"
        ? await execute("engine.batch", sceneDetectionSplitBatch(comp, layer.id, cuts))
        : await execute("layer.sceneEditDetection", { comp: comp.id, layer: layer.id, mode, cuts, wait: true });
      if (success) onClose();
      else setError("Die Szenen konnten nicht übernommen werden.");
    } catch (cause) {
      setError(errorMessage(cause, "Die Szenen konnten nicht übernommen werden."));
    } finally {
      setApplying(false);
    }
  };

  return { threshold, setThreshold, mode, setMode, cuts, detecting, applying, pending, error, detect, apply, reset };
}
