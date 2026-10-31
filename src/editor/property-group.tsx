import { PropertyField } from "./property-field";
import type { PropertyGroupProps } from "./types/properties";

export function PropertyGroup({ group, context }: PropertyGroupProps) {
  return <div className="property-group">
    {group.children.map((node) => "children" in node
      ? <details key={node.uid} open={node.path === "transform"}><summary>{node.name}</summary><PropertyGroup group={node} context={context} /></details>
      : <PropertyField key={`${node.uid}:${context.time}:${JSON.stringify(node.value)}:${JSON.stringify(node.keys)}`} property={node} context={context} />)}
  </div>;
}
