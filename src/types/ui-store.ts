import type { uiPreferencesSchema } from "@/stores/ui-store";

import { z } from "zod";

export type UiPreferences = z.infer<typeof uiPreferencesSchema>;

export type UiState = UiPreferences & {
  setTheme: (theme: UiPreferences["theme"]) => void;
  change: (values: Partial<UiPreferences>) => void;
};
