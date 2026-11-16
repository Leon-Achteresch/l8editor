import { useRef } from "react";
import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { VectorValueProvider } from "./vector-values/VectorValueProvider";
import { PropertyGroup } from "./PropertyGroup";
import type { PropertyPanelProps } from "./types/properties";

export function PropertyPanel({ tree, context, name, expanded, revealPath }: PropertyPanelProps) {
  const { reveal } = useMotionFeedback();
  const generation = useRef(context?.projectGeneration ?? "none");
  // A temporary deselection has no context; the next known project still invalidates the copy.
  if (context?.projectGeneration !== undefined) generation.current = context.projectGeneration;
  return <VectorValueProvider key={generation.current}><m.section {...reveal} className="property-panel" aria-label="Ebeneneigenschaften">
    {name && <h2>{name}</h2>}
    {context?.locked && <p className="studio-meta property-panel-locked" role="status">Ebene gesperrt</p>}
    {!tree || !context ? <p className="muted">Wähle eine Ebene in der Timeline, um ihre Eigenschaften und Keyframes zu bearbeiten.</p>
      : <PropertyGroup key={`${context.comp}:${context.layer}:${expanded}:${revealPath ?? ""}:${tree.children.map((node) => node.path).join()}`} expanded={expanded} group={tree} context={context} />}
  </m.section></VectorValueProvider>;
}
