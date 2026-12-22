import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { propertyTerm } from "../inspector/lib/property-labels";
import { propertyIndent } from "./lib/property-indent";
import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TimelinePropertyGroup } from "./TimelinePropertyGroup";
import type { TimelinePropertyBranchProps } from "./types/property-branch";

export function TimelinePropertyBranch({ group, context, depth, expanded }: TimelinePropertyBranchProps) {
  const [open, setOpen] = useState(expanded || group.path === "transform");
  return <>
    <div className="layer-property-row layer-property-group">
      <div className="layer-property-cell" style={{ paddingLeft: propertyIndent(depth) }}><Button variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? <ChevronDown size={11} /> : <ChevronRight size={11} />}<GlossaryTerm id={propertyTerm(group.path, group.name)}>{group.name}</GlossaryTerm>
      </Button></div><div className="layer-time-cell" />
    </div>
    {open && <TimelinePropertyGroup nodes={group.children} context={context} depth={depth + 1} expanded={expanded} />}
  </>;
}
