import { create } from "zustand";
import type { MaskEditingState } from "@/types/mask-editing";

export const maskEditingKey = (comp: number, layer: number) => `${comp}:${layer}`;

export const useMaskEditingStore = create<MaskEditingState>()((set) => ({
  layer: null,
  setLayer: (layer) => set({ layer }),
}));
