import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { PropertyGroup } from "./PropertyGroup";
import type { PropertyPanelProps } from "./types/properties";

export function PropertyPanel({ tree, context, name, expanded, revealPath }: PropertyPanelProps) {
  const { reveal } = useMotionFeedback();
  return <m.section {...reveal} className="property-panel" aria-label="Ebeneneigenschaften">
    {name && <h2>{name}</h2>}
    {context?.locked && <p className="studio-meta property-panel-locked" role="status">Ebene gesperrt</p>}
    {!tree || !context ? <p className="muted">Wähle eine Ebene in der Timeline, um ihre Eigenschaften und Keyframes zu bearbeiten.</p>
      : <PropertyGroup key={`${context.comp}:${context.layer}:${expanded}:${revealPath ?? ""}:${tree.children.map((node) => node.path).join()}`} expanded={expanded} group={tree} context={context} />}
  </m.section>;
}
