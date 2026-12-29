import { ArrowDown } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { Button } from "@/components/ui/button";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import type { StudioScrollButtonProps } from "./types/studio-chat-props";

export function StudioScrollButton({ shown, onClick }: StudioScrollButtonProps) {
  const { reveal } = useMotionFeedback();
  return <AnimatePresence>{shown && <m.div {...reveal} className="studio-scroll">
    <Button variant="outline" size="sm" onClick={onClick}><ArrowDown aria-hidden="true" />Nach unten</Button>
  </m.div>}</AnimatePresence>;
}
