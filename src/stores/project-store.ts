import { create } from "zustand";
import type { ProjectState } from "@/types/project-state";

export const useProjectStore = create<ProjectState>()((set) => ({
  path: null,
  epoch: 0,
  setProject: (path, epoch) => set({ path, epoch }),
}));
