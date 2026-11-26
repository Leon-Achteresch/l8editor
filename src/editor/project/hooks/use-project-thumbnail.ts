import { useContext, useEffect, useRef, useState } from "react";
import { observeThumbnail } from "../lib/observe-thumbnail";
import { ProjectThumbnailContext } from "../lib/project-thumbnail-context";
import { useQuery } from "@tanstack/react-query";
import { engineCall, frameSchema } from "../../lib/engine";
import type { ProjectItem } from "../types/project-workspace";

const THUMBNAIL_CACHE_MS = 60_000;

export function useProjectThumbnail(item: ProjectItem) {
  const generation = useContext(ProjectThumbnailContext);
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(() => typeof IntersectionObserver === "undefined");
  const folder = item.type === "Folder";
  useEffect(() => {
    if (folder || !ref.current || typeof IntersectionObserver === "undefined") return;
    return observeThumbnail(ref.current, setVisible);
  }, [folder]);

  const query = useQuery({
    queryKey: ["project-thumbnail", generation, item.id],
    queryFn: async () => {
      const result = await engineCall("l8.thumbnail", { item: item.id });
      return result === null ? null : frameSchema.parse(result).src;
    },
    enabled: !folder && visible,
    // Edits invalidate this generation even while its thumbnails are still fresh.
    staleTime: THUMBNAIL_CACHE_MS,
    gcTime: THUMBNAIL_CACHE_MS,
    retry: false,
    refetchOnWindowFocus: false,
  });
  return { ref, data: query.data, isLoading: query.isLoading, isError: query.isError };
}
