import { message } from "@tauri-apps/plugin-dialog";
import { exportIsRunning } from "./update-safety";
import { withinTime } from "./within-time";

const STOP_AND_CLOSE = "Abbrechen und schließen";

export async function confirmRunningExport(timeoutMs: number) {
  if (!await withinTime(exportIsRunning(), timeoutMs)) return true;
  const choice = await message("Export läuft noch. Abbrechen und schließen?", {
    title: "l8editor", kind: "warning", buttons: { ok: STOP_AND_CLOSE, cancel: "Weiter exportieren" },
  });
  return choice === STOP_AND_CLOSE;
}
