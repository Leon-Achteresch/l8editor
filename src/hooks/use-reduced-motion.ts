import { useReducedMotion as useSystemReducedMotion } from "motion/react";
import { useUiStore } from "@/stores/ui-store";

export function useReducedMotion() {
  const system = useSystemReducedMotion();
  return useUiStore((state) => state.motion) === "reduced" || Boolean(system);
}
