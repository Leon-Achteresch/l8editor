import type { StudioRun } from "../types/studio-run";
import type { StudioRuns } from "../types/studio-runs";
import type { StudioData } from "../types/studio-state";
import { samePath } from "./studio-lists";

export function runOf({ run, background }: StudioRuns, thread: string | null): StudioRun | null {
  if (thread === null) return null;
  return run?.thread === thread ? run : background[thread] ?? null;
}

export function allRuns({ run, background }: StudioRuns): StudioRun[] {
  return [...(run ? [run] : []), ...Object.values(background)];
}

export function ownAnswers(runs: StudioRuns) {
  return allRuns(runs).filter(({ place }) => place !== "child");
}

export function backgroundIn(state: Pick<StudioData, "background" | "threads">, project: string | null): StudioRun | null {
  if (project === null) return null;
  return Object.values(state.background).find((run) => run.place === "background" && samePath(state.threads[run.thread]?.project ?? null, project)) ?? null;
}

export function runWith(runs: StudioRuns, answer: string): StudioRun | null {
  return allRuns(runs).find((run) => run.answer === answer) ?? null;
}

export function withRun(runs: StudioRuns, run: StudioRun): Partial<StudioRuns> {
  return run.place === "app" ? { run } : { background: { ...runs.background, [run.thread]: run } };
}

export function withoutRun({ run, background }: StudioRuns, { answer }: StudioRun): Partial<StudioRuns> {
  if (run?.answer === answer) return { run: null };
  return { background: Object.fromEntries(Object.entries(background).filter(([, known]) => known.answer !== answer)) };
}
