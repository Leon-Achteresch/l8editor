import { create } from "zustand";
import type { MaskEditingState } from "@/types/mask-editing";

export const maskEditingKey = (comp: number, layer: number) => `${comp}:${layer}`;

export const useMaskEditingStore = create<MaskEditingState>()((set) => ({
  layer: null,
  opening: false,
  selection: { mask: null, points: [] },
  erase: null,
  setLayer: (layer) => set({ layer, opening: layer !== null, selection: { mask: null, points: [] } }),
  opened: () => set({ opening: false }),
  select: (selection) => set({ selection }),
  setErase: (erase) => set({ erase }),
}));
