import { useQueryClient } from "@tanstack/react-query";
import { save } from "@tauri-apps/plugin-dialog";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { engineCall } from "@/editor/lib/engine";
import { refreshSavedEditorState } from "@/editor/lib/editor-draft-commit";
import { errorMessage } from "@/lib/error-message";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { uiPreferencesSchema, useUiStore } from "@/stores/ui-store";
import { pickEngineValues } from "../lib/engine-settings";
import { PORTABLE_ENGINE_KEYS } from "../lib/reset-settings";
import { parseSettingsFile, portableEditorSettings, settingsFile } from "../lib/settings-file";
import type { SettingsFile } from "../types/settings-file";

async function currentShortcuts(): Promise<SettingsFile["shortcuts"]> {
  const preset = await engineCall("shortcuts.export") as SettingsFile["shortcuts"];
  return preset && Object.keys(preset.overrides).length ? preset : null;
}

export function useSettingsTransfer() {
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<void>, failure: string) => {
    setBusy(true);
    try { await work(); }
    catch (cause) { toast.error(errorMessage(cause, failure)); }
    finally { setBusy(false); }
  };
  const exportSettings = () => run(async () => {
    const path = await save({ title: "Einstellungen exportieren", defaultPath: "l8editor-einstellungen.json", filters: [{ name: "Einstellungen", extensions: ["json"] }] });
    if (!path) return;
    const settings = settingsFile({
      appearance: uiPreferencesSchema.parse(useUiStore.getState()),
      editor: portableEditorSettings(useEditorSettings.getState()),
      engine: pickEngineValues(await engineCall("prefs.get"), PORTABLE_ENGINE_KEYS),
      shortcuts: await currentShortcuts(),
    });
    await engineCall("l8.exportSettings", { path, settings });
    toast.success("Einstellungen exportiert.");
  }, "Einstellungen konnten nicht exportiert werden.");
  const importSettings = (file: File | undefined) => file && run(async () => {
    const settings = parseSettingsFile(await file.text());
    useUiStore.getState().change(settings.appearance);
    useEditorSettings.setState(settings.editor);
    const rejected: string[] = [];
    for (const [key, value] of Object.entries(settings.engine)) {
      try { await engineCall("prefs.set", { key, value }); }
      catch { rejected.push(key); }
    }
    if (settings.shortcuts) await engineCall("shortcuts.import", { preset: settings.shortcuts });
    await refreshSavedEditorState();
    await client.invalidateQueries({ queryKey: ["engine"] });
    if (rejected.length) toast.warning(`Einstellungen importiert. ${rejected.length === 1 ? "1 Wert passte nicht und blieb" : `${rejected.length} Werte passten nicht und blieben`} unverändert.`);
    else toast.success("Einstellungen importiert.");
  }, "Einstellungen konnten nicht importiert werden.");
  return { busy, exportSettings, importSettings };
}
