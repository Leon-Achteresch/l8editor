import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useState } from "react";
import { z } from "zod";
import type { AiConfirmRequest } from "../types/ai-confirm-request";

const CONFIRM_EVENT = "ai:confirm";
const requestSchema = z.object({ id: z.string(), tool: z.string(), args: z.unknown() });

export function useConfirmRequests() {
  const [queue, setQueue] = useState<AiConfirmRequest[]>([]);

  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    listen(CONFIRM_EVENT, (event) => {
      const request = requestSchema.safeParse(event.payload);
      if (request.success) setQueue((current) => [...current, request.data]);
    }).then(
      (stop) => { if (disposed) stop(); else unlisten = stop; },
      (cause: unknown) => console.error("Rückfragen des Agenten können nicht empfangen werden.", cause),
    );
    return () => { disposed = true; unlisten?.(); };
  }, []);

  const request = queue[0] ?? null;

  function answer(approve: boolean) {
    if (!request) return;
    setQueue((current) => current.filter((entry) => entry.id !== request.id));
    invoke("ai_confirm", { id: request.id, approve }).catch((cause: unknown) => console.error("Die Antwort auf die Rückfrage ist nicht angekommen.", cause));
  }

  return { request, answer };
}
