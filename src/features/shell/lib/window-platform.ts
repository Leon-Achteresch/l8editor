import { isTauri } from "@tauri-apps/api/core";

export function usesCustomWindowControls() {
  return isTauri() && /Win|Linux/i.test(navigator.platform);
}
