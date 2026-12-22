import { invoke, isTauri } from "@tauri-apps/api/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { createDragCompositor } from "../lib/drag-compositor";
import { parseDragScene } from "../lib/drag-packet";
import type { DragCompositor, DragPlacement, DragState } from "../types/drag-layers";

const MAX_SIDE = 1920;

export function useDragLayers(comp: { id: number; width: number; height: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const compositor = useRef<DragCompositor | null>(null);
  const state = useRef<DragState>("idle");
  const generation = useRef(0);
  const latest = useRef<readonly DragPlacement[] | null>(null);
  const [visible, setVisible] = useState(false);

  const present = useCallback(() => {
    if (!compositor.current || !latest.current) return;
    compositor.current.draw(latest.current);
    setVisible(true);
  }, []);

  const clear = useCallback(() => {
    generation.current++;
    state.current = "idle";
    latest.current = null;
    compositor.current?.dispose();
    compositor.current = null;
    setVisible(false);
  }, []);

  const begin = useCallback(async (layers: number[]): Promise<boolean> => {
    clear();
    if (!isTauri() || layers.length === 0) return true;
    const version = generation.current;
    state.current = "loading";
    const canvas = canvasRef.current;
    const shown = Math.ceil(Math.max(canvas?.parentElement?.clientWidth ?? 0, canvas?.parentElement?.clientHeight ?? 0) * window.devicePixelRatio);
    try {
      const scene = parseDragScene(await invoke<unknown>("l8engine_drag_layers", { params: { comp: comp.id, layers, maxSide: Math.min(MAX_SIDE, Math.max(1, shown)) } }));
      if (version !== generation.current) return true;
      compositor.current = scene && canvas && createDragCompositor(canvas, scene, comp);
      state.current = compositor.current ? "ready" : "unsupported";
      present();
      return compositor.current !== null;
    } catch (cause) {
      if (version !== generation.current) return true;
      state.current = "unsupported";
      console.error("Ebenen konnten nicht für die Live-Vorschau vorbereitet werden.", cause);
      return false;
    }
  }, [clear, comp, present]);

  const move = useCallback((placements: readonly DragPlacement[]) => {
    latest.current = placements;
    present();
    return state.current !== "unsupported" && state.current !== "idle";
  }, [present]);

  useEffect(() => clear, [clear]);
  return { surface: { canvasRef, visible }, begin, move, clear };
}
