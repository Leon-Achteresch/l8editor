import { isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { StageHost } from "../types/stage-host";

const JOB_EVENT = "studio-stage-job";
const CANCEL_EVENT = "studio-stage-cancel";

export async function listenForStageJobs(host: StageHost): Promise<void> {
  if (!isTauri()) return;
  try {
    await listen<string>(CANCEL_EVENT, ({ payload }) => host.cancel(payload));
    await listen<string>(JOB_EVENT, ({ payload }) => { void host.run(payload); });
  } catch (cause) { console.error("Code-Szenen sind nicht bereit.", cause); }
}
