import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { z } from "zod";
import type { StudioLayoutState } from "../types/studio-layout";

const storedSchema = z.object({ sidebar: z.boolean(), preview: z.boolean(), timeline: z.boolean().default(true) });

export const useStudioLayoutStore = create<StudioLayoutState>()(persist((set) => ({
  sidebar: true,
  preview: true,
  narrowPreview: false,
  narrow: null,
  timeline: true,
  largeTimeline: false,
  maximized: false,
  tab: "video",
  seenProject: null,
  opening: null,
  jump: null,
  toggleSidebar: () => set((state) => ({ sidebar: !state.sidebar })),
  showPreview: (narrow, shown) => set({ maximized: false, ...(narrow ? { narrowPreview: shown } : { preview: shown }) }),
}), {
  name: "l8editor:studio-layout",
  version: 1,
  storage: createJSONStorage(() => localStorage),
  partialize: ({ sidebar, preview, timeline }) => ({ sidebar, preview, timeline }),
  merge: (persisted, current) => {
    const stored = storedSchema.safeParse(persisted);
    return { ...current, ...(stored.success ? stored.data : {}) };
  },
}));
