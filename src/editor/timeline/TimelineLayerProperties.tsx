import { Button } from "@/components/ui/button";
import { useTimelineProperties } from "./hooks/use-timeline-properties";
import { filterProperties } from "../inspector/lib/filter-properties";
import { TimelinePropertyGroup } from "./TimelinePropertyGroup";
import type { TimelinePropertiesProps } from "./types/row";

export function TimelineLayerProperties(props: TimelinePropertiesProps) {
  const properties = useTimelineProperties(props);
  if (!properties.data) return <div className="layer-properties-status" role={properties.isError ? "alert" : "status"}>
    {properties.isError ? <>{properties.error?.message}<Button variant="secondary" size="sm" onClick={() => { void properties.refetch(); }}>Erneut laden</Button></> : "Eigenschaften werden geladen …"}
  </div>;
  const tree = filterProperties(properties.data, props.filter ?? "");
  return <TimelinePropertyGroup key={props.filter} nodes={tree?.children ?? []} depth={0} expanded={Boolean(props.filter)} context={{
    selectedKeys: props.selectedKeys, comp: props.comp, layer: props.layer.id, layers: props.layers, time: props.time, duration: props.duration, frameRate: props.frameRate,
    start: props.layer.start, stretch: props.layer.stretch, busy: props.busy || properties.isPlaceholderData || Boolean(props.layer.switches?.locked), locked: Boolean(props.layer.switches?.locked), refreshing: properties.isPlaceholderData, execute: props.execute,
  }} />;
}
