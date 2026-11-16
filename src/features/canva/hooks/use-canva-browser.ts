import { readCanvaSessionKey } from "../lib/local-session";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useAction, useMutation, useQuery } from "convex/react";
import { useInfiniteQuery, useMutation as useTask } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { api } from "../../../../convex/_generated/api";
import { exportSchema, listingSchema } from "../../../../convex/lib/canva";
import { importCanvaExport } from "../lib/import-export";
import type { CanvaBrowserProps, CanvaFormat } from "../types/canva";

export function useCanvaBrowser({ execute }: CanvaBrowserProps) {
  const lifetime = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => controller.abort();
  }, []);
  const [localKey] = useState(readCanvaSessionKey);
  const status = useQuery(api.canva.status, { localKey });
  const begin = useAction(api.canva.begin);
  const disconnect = useMutation(api.canva.disconnect);
  const request = useAction(api.canva.request);
  const [authorizationUrl, setAuthorizationUrl] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [format, setFormat] = useState<CanvaFormat>("png");
  const designs = useInfiniteQuery({ queryKey: ["canva-designs", status?.owner, search, status?.connected], enabled: Boolean(status?.connected), initialPageParam: "", queryFn: async ({ pageParam }) => listingSchema.parse(await request({ localKey, operation: "designs", search, continuation: pageParam || undefined })), getNextPageParam: page => page.continuation });
  const task = useTask({ mutationFn: async (operation: { kind: "connect" | "disconnect" | "import" | "open"; id?: string }) => {
    if (operation.kind === "open") {
      if (!authorizationUrl) throw new Error("Bitte zuerst die Verbindung starten.");
      await invoke("canva_open_authorization", { url: authorizationUrl });
      return "Anmeldung im Browser abschließen.";
    }
    if (operation.kind === "connect") {
      const url = await begin({ localKey });
      setAuthorizationUrl(url);
      return "Anmeldelink ist bereit.";
    }
    if (operation.kind === "disconnect") { await disconnect({ localKey }); return "Canva getrennt."; }
    const signal = lifetime.current?.signal;
    let result = exportSchema.parse(await request({ localKey, operation: "export", id: operation.id, format }));
    const deadline = Date.now() + 120_000;
    while (result.job.status === "in_progress" && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 1500));
      signal?.throwIfAborted();
      result = exportSchema.parse(await request({ localKey, operation: "exportStatus", id: result.job.id }));
    }
    if (result.job.status !== "success" || !result.job.urls?.length) throw new Error("Export fehlgeschlagen oder Zeitlimit erreicht. Bitte erneut versuchen.");
    signal?.throwIfAborted();
    for (const url of result.job.urls) {
      signal?.throwIfAborted();
      const path = await importCanvaExport(url, format);
      signal?.throwIfAborted();
      if (path && !await execute("file.import", { paths: [path], sequence: false })) throw new Error("Export gespeichert, konnte aber nicht ins Projekt importiert werden.");
    }
    return isTauri() ? "Medien ins Projekt importiert." : "Datei im Downloadordner gespeichert.";
  } });
  return { native: isTauri(), authorizationUrl, status, designs, search, setSearch, format, setFormat, task };
}
