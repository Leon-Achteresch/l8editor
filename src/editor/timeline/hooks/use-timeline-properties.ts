import { useQuery } from "@tanstack/react-query";
import { engineCall } from "../../lib/engine";
import { layerPropertiesSchema } from "../../inspector/lib/properties";
import type { TimelinePropertiesProps } from "../types/row";

export function useTimelineProperties({ comp, layer, time, revision, tree, active = true }: TimelinePropertiesProps) {
  const query = useQuery({
    queryKey: ["engine", "timeline-properties", comp, layer.id, time, revision],
    queryFn: async () => layerPropertiesSchema.parse(await engineCall("layer.tree", { comp, layer: layer.id, time })).properties,
    enabled: active && !tree,
    placeholderData: (previous, previousQuery) => previousQuery?.queryKey[2] === comp && previousQuery.queryKey[3] === layer.id ? previous : undefined,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
  return { ...query, data: tree ?? query.data, isPlaceholderData: !tree && query.isPlaceholderData };
}
