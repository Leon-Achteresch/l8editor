import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { z } from "zod";
import type { StudioLayoutState } from "../types/studio-layout";

const storedSchema = z.object({ sidebar: z.boolean(), preview: z.boolean() });

export const useStudioLayoutStore = create<StudioLayoutState>()(persist((set) => ({
  sidebar: true,
  preview: true,
  narrowPreview: false,
  seenProject: null,
  toggleSidebar: () => set((state) => ({ sidebar: !state.sidebar })),
  togglePreview: (narrow) => set((state) => narrow ? { narrowPreview: !state.narrowPreview } : { preview: !state.preview }),
}), {
  name: "l8editor:studio-layout",
  version: 1,
  storage: createJSONStorage(() => localStorage),
  partialize: ({ sidebar, preview }) => ({ sidebar, preview }),
  merge: (persisted, current) => {
    const stored = storedSchema.safeParse(persisted);
    return { ...current, ...(stored.success ? stored.data : {}) };
  },
}));
