import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { z } from "zod";
import type { ThreadListState } from "../types/thread-list";

const storedSchema = z.object({ sort: z.enum(["used", "created", "own"]), closed: z.array(z.string()), projectOrder: z.array(z.string()) });

export const useThreadListStore = create<ThreadListState>()(persist((set) => ({
  sort: "used",
  closed: [],
  projectOrder: [],
  setSort: (sort) => set({ sort }),
  setOpen: (key, open) => set(({ closed }) => ({ closed: open ? closed.filter((known) => known !== key) : [...closed.filter((known) => known !== key), key] })),
  closeAll: (keys) => set({ closed: keys }),
  orderProjects: (projectOrder) => set({ projectOrder, sort: "own" }),
}), {
  name: "l8editor:studio-list",
  version: 1,
  storage: createJSONStorage(() => localStorage),
  partialize: ({ sort, closed, projectOrder }) => ({ sort, closed, projectOrder }),
  merge: (persisted, current) => {
    const stored = storedSchema.safeParse(persisted);
    return { ...current, ...(stored.success ? stored.data : {}) };
  },
}));
