import { invoke, isTauri } from "@tauri-apps/api/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { createLiveValue } from "../../../playback/lib/live-value";
import { createDragCompositor } from "../lib/drag-compositor";
import { parseDragScene } from "../lib/drag-packet";
import type { DragCompositor, DragPlacement, DragRequest, DragState } from "../types/drag-layers";

const MAX_SIDE = 1920;

export function useDragLayers(comp: { id: number; width: number; height: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const compositor = useRef<DragCompositor | null>(null);
  const state = useRef<DragState>("idle");
  const generation = useRef(0);
  const latest = useRef<readonly DragPlacement[] | null>(null);
  const fallback = useRef<(() => void) | null>(null);
  const [visible] = useState(() => createLiveValue(false));
  const [canvasKey, setCanvasKey] = useState(0);

  const present = () => {
    if (state.current !== "ready" || !latest.current) return;
    compositor.current?.draw(latest.current);
    visible.set(true);
  };

  const clear = useCallback(() => {
    generation.current++;
    state.current = "idle";
    latest.current = null;
    fallback.current = null;
    compositor.current?.unload();
    visible.set(false);
  }, [visible]);

  const giveUp = () => {
    state.current = "unsupported";
    visible.set(false);
    fallback.current?.();
  };

  const replaceLostCanvas = () => {
    compositor.current = null;
    setCanvasKey((key) => key + 1);
    if (state.current === "ready") giveUp();
  };

  const begin = async ({ layers, side, onUnavailable }: DragRequest) => {
    clear();
    if (!isTauri() || layers.length === 0) return;
    const version = generation.current;
    state.current = "loading";
    fallback.current = onUnavailable;
    try {
      const scene = parseDragScene(await invoke<unknown>("l8engine_drag_layers", { params: { comp: comp.id, layers: layers.map((layer) => layer.id), maxSide: Math.min(MAX_SIDE, Math.max(1, Math.round(side))) } }));
      if (version !== generation.current) return;
      if (scene && canvasRef.current) compositor.current ??= createDragCompositor(canvasRef.current, replaceLostCanvas);
      if (!scene || !compositor.current?.load(scene, comp, layers)) { giveUp(); return; }
      state.current = "ready";
      present();
    } catch (cause) {
      if (version !== generation.current) return;
      console.error("Ebenen konnten nicht für die Live-Vorschau vorbereitet werden.", cause);
      giveUp();
    }
  };

  const move = (placements: readonly DragPlacement[]) => {
    latest.current = placements;
    present();
    return state.current === "loading" || state.current === "ready";
  };

  useEffect(() => () => {
    clear();
    compositor.current?.dispose();
    compositor.current = null;
  }, [clear]);
  return { surface: { canvasRef, visible, canvasKey }, begin, move, clear };
}
