import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { MotionPresets } from "./animation/MotionPresets";
import { PropertyGroup } from "./property-group";
import type { PropertyPanelProps } from "./types/properties";

export function PropertyPanel({ tree, context, name, expanded }: PropertyPanelProps) {
  const { reveal } = useMotionFeedback();
  return <m.section {...reveal} className="property-panel" aria-label="Ebeneneigenschaften">
    {name && <h2>{name}</h2>}
    {!tree || !context ? <p className="muted">Wähle eine Ebene in der Timeline, um ihre Eigenschaften und Keyframes zu bearbeiten.</p>
      : <>{!expanded && <MotionPresets key={`${context.comp}:${context.layer}`} tree={tree} context={context} />}<p className="muted">Werte bei {context.time.toFixed(3)} s. Änderungen an animierten Werten setzen einen Keyframe.</p><PropertyGroup key={`${context.comp}:${context.layer}:${expanded}:${tree.children.map((node) => node.path).join()}`} expanded={expanded} group={tree} context={context} /></>}
  </m.section>;
}
