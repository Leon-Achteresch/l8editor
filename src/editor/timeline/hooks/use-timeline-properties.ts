import { useQuery } from "@tanstack/react-query";
import { engineCall } from "../../lib/engine";
import { layerPropertiesSchema } from "../../lib/properties";
import type { TimelinePropertiesProps } from "../types/row";

export function useTimelineProperties({ comp, layer, time, revision, tree }: TimelinePropertiesProps) {
  const query = useQuery({
    queryKey: ["engine", "timeline-properties", comp, layer.id, time, revision],
    queryFn: async () => layerPropertiesSchema.parse(await engineCall("layer.tree", { comp, layer: layer.id, time })).properties,
    enabled: !tree,
    retry: false,
  });
  return { ...query, data: tree ?? query.data };
}
