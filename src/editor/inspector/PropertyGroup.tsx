import { groupAnchor } from "@/features/guide/lib/guide-anchors";
import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { propertyTerm } from "./lib/property-labels";
import { PropertyField } from "./PropertyField";
import { EffectActions } from "../effects/EffectActions";
import { WarpAnalysis } from "../effects/WarpAnalysis";
import { isWarpStabilizer, withoutWarpInternals } from "../effects/lib/warp-analysis";
import type { PropertyGroupProps } from "./types/properties";

export function PropertyGroup({ group, context, expanded }: PropertyGroupProps) {
  return <div className="property-group">
    {group.children.map((node) => "children" in node
      ? <MotionDisclosure lazy key={node.uid} guide={groupAnchor(node.path)} defaultOpen={expanded || node.path === "transform"} title={<GlossaryTerm side="left" id={propertyTerm(node.path, node.name)}>{node.name}</GlossaryTerm>} actions={group.path === "effects" ? <EffectActions effect={node} context={context} /> : undefined}>{group.path === "effects" && isWarpStabilizer(node) ? <><WarpAnalysis effect={node} context={context} /><PropertyGroup group={withoutWarpInternals(node)} context={context} expanded={expanded} /></> : <PropertyGroup group={node} context={context} expanded={expanded} />}</MotionDisclosure>
      : <PropertyField key={node.uid} property={node} context={context} />)}
  </div>;
}
