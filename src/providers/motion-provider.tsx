import { LazyMotion, MotionConfig } from "motion/react";
import type { PropsWithChildren } from "react";
import { useUiStore } from "@/stores/ui-store";

const loadMotionFeatures = () => import("@/lib/motion-features").then((module) => module.default);

export function MotionProvider({ children }: PropsWithChildren) {
  const motion = useUiStore((state) => state.motion);
  return <MotionConfig reducedMotion={motion === "reduced" ? "always" : "user"} transition={{ duration: 0.16, ease: "easeOut" }}>
    <LazyMotion features={loadMotionFeatures}>{children}</LazyMotion>
  </MotionConfig>;
}
