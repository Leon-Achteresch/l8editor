import { useEffect, useMemo, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "@/lib/toast";
import { loadRenderQueue } from "@/editor/timeline/lib/render-queue";
import { useGuideStore } from "../lib/guide-store";
import type { GuideWorld } from "../types/guide-run";
import type { GuideHostProps } from "../types/guide-view";

const QUEUE_POLL_MS = 800;
const STARTED = new Set(["Queued", "Rendering", "Done"]);

function useExporting(active: boolean) {
  const since = useRef<number | null>(null);
  const before = useRef<ReadonlySet<number> | null>(null);
  const { data, dataUpdatedAt } = useQuery({ queryKey: ["engine", "render-queue"], queryFn: loadRenderQueue, enabled: active, retry: false, refetchInterval: active ? QUEUE_POLL_MS : false });
  if (!active) {
    since.current = null;
    before.current = null;
    return false;
  }
  since.current ??= Date.now();
  if (!data || dataUpdatedAt < since.current) return false;
  before.current ??= new Set(data.items.map((item) => item.id));
  return data.items.some((item) => STARTED.has(item.status ?? "") && !before.current?.has(item.id));
}

export function useGuideWorld({ snapshot, playing }: Pick<GuideHostProps, "snapshot" | "playing">) {
  const run = useGuideStore((state) => state.run);
  const request = useGuideStore((state) => state.request);
  const observe = useGuideStore((state) => state.observe);
  const close = useGuideStore((state) => state.close);
  const goal = run?.status === "running" ? run.guide.steps[run.index].done.kind : null;
  const exporting = useExporting(goal === "export");
  const world = useMemo<GuideWorld | null>(() => snapshot && {
    epoch: snapshot.project.epoch ?? 0,
    comp: snapshot.comp,
    comps: snapshot.project.items.flatMap((item) => item.type === "Composition" ? [item.id] : []),
    time: snapshot.project.time,
    selected: snapshot.project.selectedLayers,
    tree: snapshot.layer?.properties ?? null,
    playing, exporting, opened: null,
  }, [snapshot, playing, exporting]);
  const active = run !== null || request !== null;
  useEffect(() => { if (world && active) observe(world); }, [world, active, request, observe]);
  useEffect(() => {
    if (run?.status !== "stopped") return;
    toast("Führung beendet, weil ein anderes Projekt offen ist.");
    close();
  }, [run?.status, close]);
  return { run, world };
}
