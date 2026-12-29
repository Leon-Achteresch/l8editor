import { useId, useState } from "react";
import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { Button } from "@/components/ui/button";
import type { MotionDisclosureProps } from "./types/motion-disclosure";

export function MotionDisclosure({ title, actions, children, defaultOpen = false, lazy = false, disabled = false, className = "", guide, onOpenChange }: MotionDisclosureProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [hasOpened, setHasOpened] = useState(defaultOpen);
  const id = useId();
  const { duration } = useMotionFeedback();
  const trigger = <Button variant="ghost" className="motion-disclosure-trigger" data-guide={guide} id={`${id}-trigger`} type="button"
      disabled={disabled} aria-expanded={open} aria-controls={id} onClick={() => { setHasOpened(true); setOpen(!open); onOpenChange?.(!open); }}>
      <m.span aria-hidden="true" animate={{ rotate: open ? 90 : 0 }} transition={{ duration }}>›</m.span>{title}
    </Button>;
  return <div className={`motion-disclosure ${className}`}>
    {actions ? <div className="motion-disclosure-heading">{trigger}{actions}</div> : trigger}
    <m.div id={id} role="region" aria-labelledby={`${id}-trigger`} aria-hidden={!open} inert={!open}
      initial={false} animate={{ height: open ? "auto" : 0, opacity: open ? 1 : 0 }}
      transition={{ duration }} className="motion-disclosure-content">
      <div className="motion-disclosure-body">{(!lazy || hasOpened) && children}</div>
    </m.div>
  </div>;
}
