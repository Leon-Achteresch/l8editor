import { create } from "zustand";
import type { AiActivityState } from "@/types/ai-activity";

export const useAiActivityStore = create<AiActivityState>()((set, get) => ({
  owner: null,
  begin: (owner) => {
    const current = get().owner;
    if (current !== null && current !== owner) return false;
    set({ owner });
    return true;
  },
  end: (owner) => { if (get().owner === owner) set({ owner: null }); },
}));
