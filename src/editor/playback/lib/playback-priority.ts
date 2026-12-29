import { invoke, isTauri } from "@tauri-apps/api/core";

export function setPlaybackPriority(active: boolean): void {
  if (!isTauri()) return;
  void invoke("l8engine_playback_priority", { active }).catch((cause: unknown) => {
    console.error("Vorrang für die Wiedergabe konnte nicht gesetzt werden.", cause);
  });
}
