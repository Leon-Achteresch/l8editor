import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { errorMessage } from "@/lib/error-message";
import { loadRenderQueue } from "../../../timeline/lib/render-queue";
import { confirmReplacement } from "../../../export/lib/confirm-replacement";
import { chooseProxyFile, queueProxy } from "../lib/project-proxy";
import type { ProjectProxyProps, ProxyJobState } from "../types/project-proxy";

const FINISHED = new Set(["Done", "Failed", "UserStopped"]);
const POLL_MS = 400;

export function useProjectProxy({ item, execute }: ProjectProxyProps) {
  const [job, setJob] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const queue = useQuery({
    queryKey: ["engine", "proxy-render", job],
    queryFn: async () => {
      const current = await loadRenderQueue();
      if (current.items.find(entry => entry.id === job)?.status === "Done") await execute("project.summary");
      return current;
    },
    enabled: job !== null,
    retry: false,
    refetchInterval: query => FINISHED.has(query.state.data?.items.find(entry => entry.id === job)?.status ?? "") ? false : POLL_MS,
  });
  const entry = queue.data?.items.find(candidate => candidate.id === job);
  const progress = queue.data?.progress;
  const state: ProxyJobState = job === null || !entry || entry.status === "Done" ? { status: "idle" }
    : entry.status === "Failed" ? { status: "failed", message: entry.failure ?? "Proxy konnte nicht erstellt werden." }
      : { status: "rendering", percent: progress?.current === job && progress.total > 0 ? Math.round(progress.done / progress.total * 100) : null };
  const run = async (task: () => Promise<void>, fallback: string) => {
    setError(null);
    try { await task(); }
    catch (cause) { setError(errorMessage(cause, fallback)); }
  };
  const command = (name: string, params: Record<string, unknown>, fallback: string) => run(async () => {
    if (!await execute(name, { item: item.id, ...params })) throw new Error(fallback);
  }, fallback);
  return {
    job: state,
    error: queue.isError ? errorMessage(queue.error, "Fortschritt nicht abrufbar.") : error,
    rendering: state.status === "rendering",
    create: () => run(async () => {
      const queued = await queueProxy(item.id);
      if (!await confirmReplacement({})) {
        await execute("renderQueue.remove", { item: queued });
        return;
      }
      setJob(queued);
      if (!await execute("renderQueue.render", { wait: false })) throw new Error("Rendern konnte nicht starten.");
    }, "Proxy konnte nicht erstellt werden."),
    choose: () => run(async () => {
      const path = await chooseProxyFile(item.name);
      if (path && !await execute("file.setProxy", { item: item.id, path })) throw new Error("Datei taugt nicht als Proxy.");
    }, "Datei taugt nicht als Proxy."),
    toggle: () => command("file.useProxy", { on: !item.proxy?.enabled }, "Umschalten fehlgeschlagen."),
    remove: () => command("file.setProxyNone", {}, "Entfernen fehlgeschlagen."),
  };
}
