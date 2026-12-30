import { errorMessage } from "@/lib/error-message";
import type { OpenStage, StageBackend, StageHost, StageOpener, StageTalk } from "../types/stage-host";
import { driveStage } from "./drive-stage";
import { keepAwake } from "./keep-awake";
import { StageFailure } from "./stage-failure";
import { StageStopped } from "./stage-stopped";
import { talkToStage } from "./stage-talk";

const FAILED = "Die Szene ließ sich nicht rechnen.";

export function createStageHost(backend: StageBackend, open: StageOpener): StageHost {
  const jobs = new Map<string, AbortController>();
  let last: Promise<void> = Promise.resolve();

  async function render(id: string, signal: AbortSignal, log: string[]) {
    let stage: OpenStage | null = null;
    let talk: StageTalk | null = null;
    const sleepAgain = keepAwake();
    try {
      const job = await backend.job(id);
      if (signal.aborted) throw new StageStopped();
      stage = await open(job);
      talk = talkToStage(stage.port, signal, log);
      await talk.within(stage.loaded);
      await driveStage(job, talk, backend);
    } finally {
      talk?.close();
      stage?.close();
      sleepAgain();
    }
  }

  async function work(id: string, signal: AbortSignal) {
    const log: string[] = [];
    try {
      if (signal.aborted) return;
      await render(id, signal, log);
      if (!signal.aborted) await backend.done(id, { log });
    } catch (cause) {
      if (signal.aborted || cause instanceof StageStopped) return;
      const line = cause instanceof StageFailure ? cause.line : undefined;
      const error = { message: errorMessage(cause, FAILED), ...(line === undefined ? {} : { line }) };
      await backend.done(id, { error, log }).catch((unsent: unknown) => { console.error("Der Auftrag der Szene ließ sich nicht beenden.", unsent); });
    }
  }

  return {
    run: (id) => {
      if (jobs.has(id)) return last;
      const controller = new AbortController();
      jobs.set(id, controller);
      last = last.then(() => work(id, controller.signal)).finally(() => { jobs.delete(id); });
      return last;
    },
    cancel: (id) => { jobs.get(id)?.abort(); },
  };
}
