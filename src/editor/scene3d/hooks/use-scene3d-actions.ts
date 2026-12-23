import { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { errorMessage } from "@/lib/error-message";
import { MODEL_EXTENSIONS } from "../lib/scene3d-options";
import { hasSurface, isModel, objectBatch } from "../lib/scene3d-batch";
import type { Scene3dPanelProps, Scene3dTemplate } from "../types/scene3d";

export function useScene3dActions({ comp, selectedLayers, busy, execute }: Scene3dPanelProps) {
  const [error, setError] = useState<string | null>(null);
  const selected = comp?.layers.filter((layer) => selectedLayers.includes(layer.id)) ?? [];
  const models = selected.filter(isModel).map((layer) => layer.id);
  const surfaces = selected.filter(hasSurface).map((layer) => layer.id);
  const run = (command: string, params: Record<string, unknown> = {}) => {
    if (!comp || busy) return;
    setError(null);
    void execute(command, { comp: comp.id, ...params });
  };
  const chooseModel = async (then: (path: string) => void) => {
    setError(null);
    try {
      const path = await open({ title: "3D-Modell wählen", multiple: false, directory: false, filters: [{ name: "3D-Modell", extensions: MODEL_EXTENSIONS }] });
      if (typeof path === "string") then(path);
    } catch (cause) {
      setError(errorMessage(cause, "Das Modell konnte nicht gewählt werden."));
    }
  };
  return {
    error,
    disabled: busy || !comp,
    canStyle: surfaces.length > 0,
    hasModel: models.length > 0,
    applyTemplate: (template: Scene3dTemplate) => run("scene3d.template", { template }),
    applyProductModel: () => void chooseModel((path) => run("scene3d.template", { template: "product", path })),
    addObject: (kind: string) => {
      if (kind === "model") void chooseModel((path) => run("scene3d.model", { path }));
      else if (comp) run("engine.batch", objectBatch(kind, comp.id));
    },
    applyMaterial: (preset: string) => run("material.preset", { layers: preset === "original" ? models : surfaces, preset }),
    applyColor: (color: string) => run("material.preset", { layers: surfaces, color }),
    applyLight: (preset: string) => run("scene3d.lighting", { preset }),
    moveCamera: (move: string) => run("scene3d.cameraMove", { move }),
    applyFocus: (blur: string) => run("scene3d.focus", { blur: Number(blur) }),
  };
}
