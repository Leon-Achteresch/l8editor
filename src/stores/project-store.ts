import { create } from "zustand";
import type { ProjectState } from "@/types/project-state";

export const useProjectStore = create<ProjectState>()((set) => ({
  path: null,
  epoch: 0,
  userEpoch: null,
  revision: 0,
  setProject: (path, epoch) => set((state) => ({ path, epoch, revision: state.revision + 1 })),
  markOpenedByUser: (epoch) => set({ userEpoch: epoch }),
}));
