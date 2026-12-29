import { m } from "motion/react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { cn } from "@/lib/utils";
import { ILLUSTRATION_SOURCES } from "./lib/illustration-sources";
import type { IllustrationProps } from "./types/illustration";
import "./illustration.css";

const ENTRANCE = { type: "spring", damping: 14, stiffness: 140 } as const;

export function Illustration({ name, size, className }: IllustrationProps) {
  const reducedMotion = useReducedMotion();
  return <span className={cn("illustration", className)} style={{ width: size, height: size }} aria-hidden="true">
    <m.img src={ILLUSTRATION_SOURCES[name]} alt="" width={size} height={size} draggable={false}
      initial={reducedMotion ? false : { opacity: 0, scale: 0.88 }} animate={{ opacity: 1, scale: 1 }} transition={ENTRANCE} />
  </span>;
}
