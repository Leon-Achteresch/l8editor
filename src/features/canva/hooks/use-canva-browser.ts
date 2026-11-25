import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { cancelCanvaConnect, connectCanva, disconnectCanva, listCanvaDesigns, openCanvaPortal, readCanvaExport, readCanvaStatus, saveCanvaCredentials, startCanvaExport } from "../lib/canva-api";
import { importCanvaExport } from "../lib/import-export";
import type { CanvaBrowserProps, CanvaFormat, CanvaTask } from "../types/canva";

const STATUS_KEY = ["canva-status"];
const EXPORT_POLL_MS = 1500;
const EXPORT_TIMEOUT_MS = 120_000;

export function useCanvaBrowser({ execute }: CanvaBrowserProps) {
  const queryClient = useQueryClient();
  const lifetime = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => { controller.abort(); cancelCanvaConnect(); };
  }, []);
  const status = useQuery({ queryKey: STATUS_KEY, queryFn: readCanvaStatus });
  const [search, setSearch] = useState("");
  const [format, setFormat] = useState<CanvaFormat>("png");
  const designs = useInfiniteQuery({ queryKey: ["canva-designs", search], enabled: Boolean(status.data?.connected), initialPageParam: "", queryFn: ({ pageParam }) => listCanvaDesigns({ search, continuation: pageParam || undefined }), getNextPageParam: page => page.continuation });
  const task = useMutation({ mutationFn: async (operation: CanvaTask) => {
    if (operation.kind === "portal") { await openCanvaPortal(); return "Canva im Browser geöffnet."; }
    if (operation.kind === "configure") { await saveCanvaCredentials(operation.clientId, operation.clientSecret); return "Zugangsdaten gespeichert."; }
    if (operation.kind === "connect") { await connectCanva(); return "Canva verbunden."; }
    if (operation.kind === "disconnect") { await disconnectCanva(false); return "Canva getrennt."; }
    if (operation.kind === "forget") { await disconnectCanva(true); return "Zugangsdaten entfernt."; }
    const signal = lifetime.current?.signal;
    let result = await startCanvaExport({ id: operation.id, format });
    const deadline = Date.now() + EXPORT_TIMEOUT_MS;
    while (result.job.status === "in_progress" && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, EXPORT_POLL_MS));
      signal?.throwIfAborted();
      result = await readCanvaExport(result.job.id);
    }
    if (result.job.status !== "success" || !result.job.urls?.length) throw new Error("Export fehlgeschlagen oder Zeitlimit erreicht. Bitte erneut versuchen.");
    for (const url of result.job.urls) {
      signal?.throwIfAborted();
      const path = await importCanvaExport(url, format);
      signal?.throwIfAborted();
      if (path && !await execute("file.import", { paths: [path], sequence: false })) throw new Error("Export gespeichert, konnte aber nicht ins Projekt importiert werden.");
    }
    return "Medien ins Projekt importiert.";
  }, onSettled: (_data, _error, operation) => {
    if (operation.kind === "import" || operation.kind === "portal") return;
    queryClient.removeQueries({ queryKey: ["canva-designs"] });
    return queryClient.invalidateQueries({ queryKey: STATUS_KEY });
  } });
  return { status, designs, search, setSearch, format, setFormat, task };
}
