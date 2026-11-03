import { invoke, isTauri } from "@tauri-apps/api/core";

export async function cancelTracking(id: string) {
  if (!isTauri()) throw new Error("Tracking-Abbruch benötigt die Desktop-App.");
  const result: unknown = await invoke("l8engine_cancel_tracking", { id });
  if (typeof result !== "boolean") throw new Error("Ungültige Tracking-Antwort.");
  return result;
}
