import { create } from "zustand";
import { createJSONStorage, devtools, persist } from "zustand/middleware";
import { z } from "zod";

export const uiPreferencesSchema = z.object({
  theme: z.enum(["system", "light", "dark"]),
});

export type UiPreferences = z.infer<typeof uiPreferencesSchema>;

type UiState = UiPreferences & {
  setTheme: (theme: UiPreferences["theme"]) => void;
};

export const useUiStore = create<UiState>()(
  devtools(
    persist(
      (set) => ({
        theme: "system",
        setTheme: (theme) => set({ theme }),
      }),
      {
        name: "l8editor:ui",
        version: 1,
        storage: createJSONStorage(() => localStorage),
        partialize: ({ theme }) => ({ theme }),
        merge: (persisted, current) => {
          const result = uiPreferencesSchema.safeParse(persisted);
          return { ...current, ...(result.success ? result.data : {}) };
        },
      },
    ),
    { name: "l8editor/ui", enabled: import.meta.env.DEV },
  ),
);
