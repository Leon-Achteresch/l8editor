import { TimelinePropertyBranch } from "./TimelinePropertyBranch";
import { TimelinePropertyRow } from "./TimelinePropertyRow";
import type { TimelinePropertyGroupProps } from "./types/row";

export function TimelinePropertyGroup({ nodes, context, depth, expanded }: TimelinePropertyGroupProps) {
  return <>{nodes.map((node) => "children" in node
    ? <TimelinePropertyBranch key={node.uid} group={node} context={context} depth={depth} expanded={expanded} />
    : <TimelinePropertyRow key={`${node.uid}:${context.time}:${JSON.stringify(node.value)}:${JSON.stringify(node.keys)}`} property={node} context={context} depth={depth} />)}</>;
}
