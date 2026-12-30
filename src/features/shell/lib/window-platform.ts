import { isTauri } from "@tauri-apps/api/core";

export function usesCustomWindowControls() {
  return isTauri() && /Win|Linux/i.test(navigator.platform);
}

export function isMacApp() {
  return isTauri() && /Mac/i.test(navigator.platform);
}

export function usesMacWindowHeader() {
  return isMacApp();
}
