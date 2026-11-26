import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { readProjectUsage, usageLocations } from "../lib/project-usage";
import type { ProjectUsageMenuProps } from "../types/project-usage";

export function useProjectUsage({ itemId, index, generation, revision }: ProjectUsageMenuProps, open: boolean) {
  const query = useQuery({
    queryKey: ["project-usage", generation, revision, itemId],
    queryFn: () => readProjectUsage(itemId),
    enabled: open,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const locations = useMemo(() => usageLocations(query.data ?? [], index), [query.data, index]);
  return { query, locations };
}
