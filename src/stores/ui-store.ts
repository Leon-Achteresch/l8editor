import type { UiState } from "@/types/ui-store";
import { create } from "zustand";
import { createJSONStorage, devtools, persist } from "zustand/middleware";
import { z } from "zod";

export const UI_SCALE = { min: 80, max: 150, step: 5 } as const;

export const STUDIO_FONT_SIZE = { min: 12, max: 20 } as const;
export const STUDIO_CODE_SIZE = { min: 10, max: 18 } as const;

export const uiPreferencesSchema = z.object({
  theme: z.enum(["system", "light", "dark"]).catch("system"),
  density: z.enum(["compact", "comfortable"]).catch("compact"),
  motion: z.enum(["system", "reduced"]).catch("system"),
  scale: z.number().int().min(UI_SCALE.min).max(UI_SCALE.max).catch(100),
  explainTerms: z.boolean().catch(true),
  studioFont: z.string().max(200).catch(""),
  studioFontSize: z.number().int().min(STUDIO_FONT_SIZE.min).max(STUDIO_FONT_SIZE.max).catch(14),
  studioCodeFont: z.string().max(200).catch(""),
  studioCodeSize: z.number().int().min(STUDIO_CODE_SIZE.min).max(STUDIO_CODE_SIZE.max).catch(13),
});

export const DEFAULT_UI_PREFERENCES = uiPreferencesSchema.parse({});

function readUiPreferences(value: unknown) {
  const parsed = uiPreferencesSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_UI_PREFERENCES;
}

export const useUiStore = create<UiState>()(
  devtools(
    persist(
      (set) => ({
        ...DEFAULT_UI_PREFERENCES,
        setTheme: (theme) => set({ theme }),
        change: (values) => set(values),
      }),
      {
        name: "l8editor:ui",
        version: 1,
        storage: createJSONStorage(() => localStorage),
        partialize: (state) => readUiPreferences(state),
        merge: (persisted, current) => ({ ...current, ...readUiPreferences(persisted) }),
      },
    ),
    { name: "l8editor/ui", enabled: import.meta.env.DEV },
  ),
);

export type { UiPreferences } from "@/types/ui-store";
