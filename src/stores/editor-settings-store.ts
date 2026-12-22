import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { DEFAULT_EDITOR_SETTINGS, readEditorSettings } from "@/lib/editor-settings";
import type { EditorSettingsState } from "@/types/editor-settings";

export const useEditorSettings = create<EditorSettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_EDITOR_SETTINGS,
      change: (section, values) => set((state) => ({ [section]: { ...state[section], ...values } })),
      restore: (sections) => set(Object.fromEntries(sections.map((section) => [section, DEFAULT_EDITOR_SETTINGS[section]]))),
    }),
    {
      name: "l8editor:settings",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => readEditorSettings(state),
      migrate: (persisted) => persisted,
      merge: (persisted, current) => ({ ...current, ...readEditorSettings(persisted) }),
    },
  ),
);
