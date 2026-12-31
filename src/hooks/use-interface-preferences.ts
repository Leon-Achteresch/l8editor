import { useEffect } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { fontFamilies } from "@/lib/font-families";
import { useUiStore } from "@/stores/ui-store";

export function useInterfacePreferences() {
  const { density, motion, scale, studioFont, studioFontSize, studioCodeFont, studioCodeSize } = useUiStore();
  useEffect(() => { document.documentElement.dataset.uiDensity = density; }, [density]);
  useEffect(() => { document.documentElement.dataset.motion = motion; }, [motion]);
  useEffect(() => {
    const { style } = document.documentElement;
    const set = (name: string, value: string | null) => { if (value) style.setProperty(name, value); else style.removeProperty(name); };
    set("--studio-font", fontFamilies(studioFont));
    set("--studio-code-font", fontFamilies(studioCodeFont));
    set("--studio-size", `${studioFontSize}px`);
    set("--studio-code-size", `${studioCodeSize}px`);
  }, [studioFont, studioFontSize, studioCodeFont, studioCodeSize]);
  useEffect(() => {
    if (!isTauri()) return;
    getCurrentWebview().setZoom(scale / 100).catch(() => console.error("Die Größe der Oberfläche konnte nicht geändert werden."));
  }, [scale]);
}
