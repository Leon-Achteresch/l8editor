import { X } from "lucide-react";
import { m } from "motion/react";
import { IconButton } from "@/components/interaction/IconButton";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { follow } from "./lib/collab-store";
import type { PersonBadgeProps } from "./types/view";

export function FollowNotice({ person }: PersonBadgeProps) {
  const { reveal } = useMotionFeedback();
  return <m.div {...reveal} className="follow-notice" data-peer={person.color} data-collab-control="">
    <span role="status">Du folgst {person.name}</span>
    <IconButton size="icon-xs" icon={<X size={12} />} title="Nicht mehr folgen" tooltip="Wieder selbst navigieren" onClick={() => follow(null)} />
  </m.div>;
}
