import { useQuery } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";
import { toast } from "@/lib/toast";
import { useExportActivityStore } from "@/stores/export-activity-store";
import { exportProgressDetails } from "../../export/lib/export-progress";
import { exportsSince, finishedExports } from "../../export/lib/finished-exports";
import { openExport } from "../../lib/open-export";
import { loadRenderQueue } from "../../timeline/lib/render-queue";

const POLL_MS = 500;

export function useExportActivity(dialogOpen: boolean) {
  const queue = useQuery({ queryKey: ["engine", "render-queue"], queryFn: loadRenderQueue, retry: false, staleTime: 0, refetchOnMount: "always", refetchInterval: POLL_MS });
  const ended = queue.isSuccess && queue.isFetchedAfterMount && !queue.data.rendering;
  const announce = useEffectEvent(() => {
    const { since, finish } = useExportActivityStore.getState();
    finish();
    const items = exportsSince(queue.data?.items ?? [], since);
    if (dialogOpen || !items.length || items.some((item) => item.status === "UserStopped")) return;
    const path = finishedExports(items).at(-1);
    if (items.some((item) => item.failure)) toast.error("Export fehlgeschlagen. Details stehen unter „Export“.");
    else toast.success("Export abgeschlossen.", path ? { action: { label: "Ordner öffnen", onClick: () => { void openExport(path, true); } } } : undefined);
  });
  useEffect(() => { if (ended) announce(); }, [ended]);
  return queue.data?.rendering ? Math.floor((exportProgressDetails(queue.data).fraction ?? 0) * 100) : 0;
}
