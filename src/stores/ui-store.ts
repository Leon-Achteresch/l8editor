import type { UiState } from "@/types/ui-store";
import { create } from "zustand";
import { createJSONStorage, devtools, persist } from "zustand/middleware";
import { z } from "zod";

export const uiPreferencesSchema = z.object({
  theme: z.enum(["system", "light", "dark"]),
  explainTerms: z.boolean().default(true),
});

export const useUiStore = create<UiState>()(
  devtools(
    persist(
      (set) => ({
        theme: "system",
        setTheme: (theme) => set({ theme }),
        explainTerms: true,
        setExplainTerms: (explainTerms) => set({ explainTerms }),
      }),
      {
        name: "l8editor:ui",
        version: 1,
        storage: createJSONStorage(() => localStorage),
        partialize: ({ theme, explainTerms }) => ({ theme, explainTerms }),
        merge: (persisted, current) => {
          const result = uiPreferencesSchema.safeParse(persisted);
          return { ...current, ...(result.success ? result.data : {}) };
        },
      },
    ),
    { name: "l8editor/ui", enabled: import.meta.env.DEV },
  ),
);

export type { UiPreferences } from "@/types/ui-store";
