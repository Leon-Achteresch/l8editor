import { create } from "zustand";
import type { ProjectState } from "@/types/project-state";

export const useProjectStore = create<ProjectState>()((set) => ({
  path: null,
  generation: 0,
  setPath: (path) => set({ path }),
  replace: (path) => set((state) => ({ path, generation: state.generation + 1 })),
}));
