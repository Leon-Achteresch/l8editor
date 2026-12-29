import { useEditorSettings } from "@/stores/editor-settings-store";

export function newTextLength() {
  const { textSeconds } = useEditorSettings.getState().timeline;
  return textSeconds > 0 ? { duration: textSeconds } : {};
}
