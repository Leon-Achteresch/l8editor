import { create } from "zustand";
import type { StudioAttentionState } from "@/types/studio-attention";

export const useStudioAttentionStore = create<StudioAttentionState>()(() => ({ waiting: false }));
