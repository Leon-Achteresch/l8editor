import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { PropertyField } from "./property-field";
import type { PropertyGroupProps } from "./types/properties";

export function PropertyGroup({ group, context, expanded }: PropertyGroupProps) {
  return <div className="property-group">
    {group.children.map((node) => "children" in node
      ? <MotionDisclosure lazy disabled={context.busy} key={node.uid} defaultOpen={expanded || node.path === "transform"} title={node.name}><PropertyGroup group={node} context={context} expanded={expanded} /></MotionDisclosure>
      : <PropertyField key={`${node.uid}:${Array.isArray(node.value) ? context.time : ""}:${JSON.stringify(node.value)}:${JSON.stringify(node.keys)}`} property={node} context={context} />)}
  </div>;
}
