import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import type { BrandLogoProps } from "./types/brand-logo";

export function BrandLogo({ compact = false }: BrandLogoProps) {
  const { hover, duration } = useMotionFeedback();
  return (
    <m.span whileHover={hover} transition={{ duration }} className="l8-brand" aria-label="l8 editor">
      <img src="/brand/l8-editor.svg" width="36" height="36" alt="" draggable={false} />
      {!compact && <span className="l8-brand-wordmark">editor<span>Motion studio</span></span>}
    </m.span>
  );
}
