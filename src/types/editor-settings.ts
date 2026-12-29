import type { z } from "zod";
import type { editorSettingsSchema } from "@/lib/editor-settings";

export type EditorSettings = z.infer<typeof editorSettingsSchema>;
export type EditorSettingsSection = keyof EditorSettings;

export interface EditorSettingsState extends EditorSettings {
  change: <K extends EditorSettingsSection>(section: K, values: Partial<EditorSettings[K]>) => void;
  restore: (sections: readonly EditorSettingsSection[]) => void;
}
