import { useId, useState } from "react";
import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { MotionButton } from "./MotionButton";
import type { MotionDisclosureProps } from "./types/motion-disclosure";

export function MotionDisclosure({ title, children, defaultOpen = false, disabled = false, className = "" }: MotionDisclosureProps) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  const { duration } = useMotionFeedback();
  return <div className={`motion-disclosure ${className}`}>
    <MotionButton variant="ghost" className="motion-disclosure-trigger" id={`${id}-trigger`} type="button"
      disabled={disabled} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
      <m.span aria-hidden="true" animate={{ rotate: open ? 90 : 0 }} transition={{ duration }}>›</m.span>{title}
    </MotionButton>
    <m.div id={id} role="region" aria-labelledby={`${id}-trigger`} aria-hidden={!open} inert={!open}
      initial={false} animate={{ height: open ? "auto" : 0, opacity: open ? 1 : 0 }}
      transition={{ duration }} className="motion-disclosure-content">
      <div className="motion-disclosure-body">{children}</div>
    </m.div>
  </div>;
}
