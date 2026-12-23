import { create } from "zustand";
import type { GuideRun, GuideState } from "../types/guide-run";
import { describeOutcome } from "./guide-hints";
import { backRun, observeRun, skipRun, startRun } from "./guide-run";

function settled(run: GuideRun | null, outcomes: Record<string, string>) {
  return { run, outcomes: run && run.status !== "running" ? { ...outcomes, [run.id]: describeOutcome(run) } : outcomes };
}

export const useGuideStore = create<GuideState>()((set) => ({
  world: null,
  request: null,
  run: null,
  outcomes: {},
  askForHelp: null,
  offerHelp: (askForHelp) => set({ askForHelp }),
  start: (source, id) => set({ request: { source, id } }),
  observe: (world) => set(({ request, run, outcomes }) => {
    if (request) {
      const replaced = run?.status === "running" ? { ...outcomes, [run.id]: describeOutcome(run) } : outcomes;
      return { world, request: null, ...settled(startRun(request, world), replaced) };
    }
    const next = run && observeRun(run, world);
    return next === run ? { world } : { world, ...settled(next, outcomes) };
  }),
  back: () => set(({ run }) => ({ run: run && backRun(run) })),
  skip: () => set(({ run, world, outcomes }) => run && world ? settled(skipRun(run, world), outcomes) : {}),
  help: (helping) => set(({ run }) => ({ run: run && { ...run, helping } })),
  stop: () => set(({ run, outcomes }) => run
    ? { run: null, request: null, outcomes: { ...outcomes, [run.id]: describeOutcome({ ...run, status: run.status === "finished" ? "finished" : "stopped" }) } }
    : { request: null }),
  close: () => set({ run: null }),
}));
