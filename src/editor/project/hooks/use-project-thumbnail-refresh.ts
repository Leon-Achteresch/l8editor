import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";

const THUMBNAIL_REFRESH_DELAY_MS = 400;

export function useProjectThumbnailRefresh(generation: number, revision: number) {
  const client = useQueryClient();
  const refreshed = useRef(revision);
  useEffect(() => {
    if (refreshed.current === revision) return;
    const timer = setTimeout(() => {
      refreshed.current = revision;
      void client.invalidateQueries({ queryKey: ["project-thumbnail", generation] });
    }, THUMBNAIL_REFRESH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [client, generation, revision]);
}
