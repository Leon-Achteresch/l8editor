import { useEffect } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { useUiStore } from "@/stores/ui-store";

export function useInterfacePreferences() {
  const { density, motion, scale } = useUiStore();
  useEffect(() => { document.documentElement.dataset.uiDensity = density; }, [density]);
  useEffect(() => { document.documentElement.dataset.motion = motion; }, [motion]);
  useEffect(() => {
    if (!isTauri()) return;
    getCurrentWebview().setZoom(scale / 100).catch(() => console.error("Die Größe der Oberfläche konnte nicht geändert werden."));
  }, [scale]);
}
