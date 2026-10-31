import { LazyMotion, MotionConfig } from "motion/react";
import type { PropsWithChildren } from "react";

const loadMotionFeatures = () => import("@/lib/motion-features").then((module) => module.default);

export function MotionProvider({ children }: PropsWithChildren) {
  return <MotionConfig reducedMotion="user" transition={{ duration: 0.16, ease: "easeOut" }}>
    <LazyMotion features={loadMotionFeatures}>{children}</LazyMotion>
  </MotionConfig>;
}
