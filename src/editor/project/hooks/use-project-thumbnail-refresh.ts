import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";

const THUMBNAIL_REFRESH_DELAY_MS = 400;
const THUMBNAIL_REFRESH_MAX_WAIT_MS = 2_000;

export function useProjectThumbnailRefresh(generation: number, revision: number) {
  const client = useQueryClient();
  const refreshed = useRef(revision);
  const pendingSince = useRef<number | null>(null);
  useEffect(() => {
    if (refreshed.current === revision) return;
    pendingSince.current ??= Date.now();
    const remaining = pendingSince.current + THUMBNAIL_REFRESH_MAX_WAIT_MS - Date.now();
    const timer = setTimeout(async () => {
      refreshed.current = revision;
      pendingSince.current = null;
      const scope = { queryKey: ["project-thumbnail", generation] };
      // Invalidation alone reuses an in-flight first render when no pixels are cached yet.
      await client.cancelQueries({ ...scope, fetchStatus: "fetching" });
      await client.invalidateQueries(scope);
    }, Math.max(0, Math.min(THUMBNAIL_REFRESH_DELAY_MS, remaining)));
    return () => clearTimeout(timer);
  }, [client, generation, revision]);
}
