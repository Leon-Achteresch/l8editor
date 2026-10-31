import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { MotionButton } from "@/components/interaction/MotionButton";
import { TimelinePropertyGroup } from "./TimelinePropertyGroup";
import type { TimelinePropertyBranchProps } from "./types/property-branch";

export function TimelinePropertyBranch({ group, context, depth, expanded }: TimelinePropertyBranchProps) {
  const [open, setOpen] = useState(expanded || group.path === "transform");
  return <>
    <div className="layer-property-row layer-property-group">
      <div className="layer-property-cell" style={{ paddingLeft: 116 + depth * 12 }}><MotionButton variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? <ChevronDown size={11} /> : <ChevronRight size={11} />}{group.name}
      </MotionButton></div><div className="layer-time-cell" />
    </div>
    {open && <TimelinePropertyGroup nodes={group.children} context={context} depth={depth + 1} expanded={expanded} />}
  </>;
}
