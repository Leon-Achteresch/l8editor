import { toast } from "sonner";
import { z } from "zod";
import { useUiStore } from "@/stores/ui-store";
import { saveWorkspaceDocument, readWorkspaceDocument } from "./workspace-sync";

const settingsSchema = z.record(z.string(), z.string());
function isPreferenceKey(key: string) {
  return key === "l8editor:ui" || key === "l8editor:effect-library" || key.startsWith("react-resizable-panels:");
}

export async function saveBrowserSettings() {
  const settings: Record<string, string> = {};
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    if (!key || !isPreferenceKey(key)) continue;
    const value = localStorage.getItem(key);
    if (value !== null) settings[key] = value;
  }
  await saveWorkspaceDocument("settings:browser", JSON.stringify(settings));
}

export async function restoreBrowserSettings() {
  const raw = await readWorkspaceDocument("settings:browser");
  if (!raw) return;
  const settings = settingsSchema.parse(JSON.parse(raw));
  for (const [key, value] of Object.entries(settings)) {
    if (!isPreferenceKey(key)) continue;
    localStorage.setItem(key, value);
    window.dispatchEvent(new StorageEvent("storage", { key, newValue: value }));
  }
  await useUiStore.persist.rehydrate();
}

export function persistBrowserSettings() {
  void saveBrowserSettings().catch(() => toast.error("Einstellungen konnten nicht für den Cloud-Abgleich vorgemerkt werden.", { id: "settings-sync" }));
}
