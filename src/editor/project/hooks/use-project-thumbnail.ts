import { useContext } from "react";
import { ProjectThumbnailContext } from "../lib/project-thumbnail-context";
import { useQuery } from "@tanstack/react-query";
import { engineCall, frameSchema } from "../../lib/engine";
import type { ProjectItem } from "../types/project-workspace";

export function useProjectThumbnail(item: ProjectItem) {
  const generation = useContext(ProjectThumbnailContext);
  return useQuery({
    queryKey: ["project-thumbnail", generation, item],
    queryFn: async () => {
      const result = await engineCall("l8.thumbnail", { item: item.id });
      return result === null ? null : frameSchema.parse(result).src;
    },
    enabled: item.type !== "Folder",
    staleTime: 0,
    gcTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}
