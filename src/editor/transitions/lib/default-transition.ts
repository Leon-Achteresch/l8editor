import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { engineCall } from "../../lib/engine";
import type { TransitionSettings } from "../types/transitions";
import { MAX_TRANSITION_SECONDS } from "./edge-time";
import { fadeCurveSchema, transitionDirectionSchema, transitionKindSchema } from "./transition-schema";

const KEYS = {
  kind: "general.defaultTransition",
  direction: "general.defaultTransitionDirection",
  curve: "general.defaultTransitionCurve",
  duration: "general.defaultTransitionSeconds",
} as const;

export const FALLBACK_TRANSITION: TransitionSettings = { kind: "dissolve", direction: "right", curve: "linear", duration: 1 };

const settingsSchema = z.object({
  kind: transitionKindSchema.catch(FALLBACK_TRANSITION.kind),
  direction: transitionDirectionSchema.catch(FALLBACK_TRANSITION.direction),
  curve: fadeCurveSchema.catch(FALLBACK_TRANSITION.curve),
  duration: z.number().positive().max(MAX_TRANSITION_SECONDS).catch(FALLBACK_TRANSITION.duration),
});

export const defaultTransitionQuery = queryOptions({
  queryKey: ["default-transition"],
  queryFn: async (): Promise<TransitionSettings> => {
    const [kind, direction, curve, duration] = await Promise.all(Object.values(KEYS).map((key) => engineCall("prefs.get", { key })));
    return settingsSchema.parse({ kind, direction, curve, duration });
  },
  staleTime: 0,
});

export async function saveDefaultTransition(settings: TransitionSettings) {
  await engineCall("prefs.set", {
    values: { [KEYS.kind]: settings.kind, [KEYS.direction]: settings.direction, [KEYS.curve]: settings.curve, [KEYS.duration]: settings.duration },
  });
}
