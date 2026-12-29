import { DEFAULT_EDITOR_SETTINGS } from "@/lib/editor-settings";
import { useEditorSettings } from "@/stores/editor-settings-store";

export function compositionDefaults() {
  const { background, ...format } = useEditorSettings.getState().project;
  return { ...format, ...(background !== DEFAULT_EDITOR_SETTINGS.project.background && { background }) };
}
