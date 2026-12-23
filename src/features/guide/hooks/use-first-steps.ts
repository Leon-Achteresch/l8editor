import { useEffect, useEffectEvent } from "react";
import type { ExecuteCommand } from "@/editor/inspector/types/properties";
import { FIRST_STEPS_EVENT, openSampleProject } from "../lib/first-steps";
import { useGuideStore } from "../lib/guide-store";
import { FIRST_STEPS, firstSteps } from "../lib/guide-topics";

export function useFirstSteps(execute: ExecuteCommand) {
  const begin = useEffectEvent(async () => {
    useGuideStore.getState().stop();
    if (await openSampleProject(execute)) useGuideStore.getState().start(firstSteps, FIRST_STEPS);
  });
  useEffect(() => {
    const listen = () => { void begin(); };
    window.addEventListener(FIRST_STEPS_EVENT, listen);
    return () => window.removeEventListener(FIRST_STEPS_EVENT, listen);
  }, []);
}
