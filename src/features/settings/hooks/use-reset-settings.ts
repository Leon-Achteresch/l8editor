import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { refreshSavedEditorState } from "@/editor/lib/editor-draft-commit";
import { engineCall } from "@/editor/lib/engine";
import { errorMessage } from "@/lib/error-message";
import { DEFAULT_UI_PREFERENCES, useUiStore } from "@/stores/ui-store";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { pickEngineValues } from "../lib/engine-settings";
import { engineKeys, localSections } from "../lib/reset-settings";
import { loadShortcuts, SHORTCUTS_KEY } from "../shortcuts/lib/shortcut-list";
import { DEFAULT_PRESET } from "../shortcuts/lib/shortcut-presets";
import { useEngineSettings } from "./use-engine-settings";
import type { SettingsSectionId } from "../types/setting";

export function useResetSettings() {
  const { desktop, saveAll } = useEngineSettings();
  const client = useQueryClient();
  const activatePreset = async (name: string) => {
    await engineCall("shortcuts.preset", { op: "select", name });
    await client.invalidateQueries({ queryKey: SHORTCUTS_KEY });
    await refreshSavedEditorState();
  };
  return async (sections: readonly SettingsSectionId[], label: string) => {
    const keys = desktop ? engineKeys(sections) : [];
    try {
      const [defaults, current] = keys.length ? await Promise.all([engineCall("l8.settingsDefaults"), engineCall("prefs.get")]) : [{}, {}];
      const appearance = useUiStore.getState();
      const editor = useEditorSettings.getState();
      const shortcuts = desktop && sections.includes("shortcuts") ? await loadShortcuts() : null;
      if (shortcuts) await activatePreset(DEFAULT_PRESET);
      if (keys.length) await saveAll(pickEngineValues(defaults, keys));
      if (sections.includes("appearance")) appearance.change(DEFAULT_UI_PREFERENCES);
      editor.restore(localSections(sections));
      toast.success(`${label} zurückgesetzt.`, { action: { label: "Rückgängig", onClick: () => {
        if (sections.includes("appearance")) appearance.change({ theme: appearance.theme, density: appearance.density, motion: appearance.motion, scale: appearance.scale });
        useEditorSettings.setState(Object.fromEntries(localSections(sections).map((section) => [section, editor[section]])));
        if (keys.length) void saveAll(pickEngineValues(current, keys)).catch(() => undefined);
        if (shortcuts) void activatePreset(shortcuts.preset).catch((cause) => { toast.error(errorMessage(cause, "Tastenkürzel konnten nicht zurückgeholt werden.")); });
      } } });
    } catch (cause) {
      toast.error(errorMessage(cause, "Zurücksetzen fehlgeschlagen."));
    }
  };
}
