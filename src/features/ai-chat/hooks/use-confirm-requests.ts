import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import { z } from "zod";
import type { AiConfirmRequest } from "../types/ai-confirm-request";

const CONFIRM_EVENT = "ai:confirm";
const PAUSE_AFTER_ANSWER_MS = 700;
const EXPIRED = "Die Rückfrage ist abgelaufen und wurde abgelehnt.";
const requestSchema = z.object({ id: z.string(), tool: z.string(), args: z.unknown(), origin: z.literal("mcp").optional() });

export function useConfirmRequests() {
  const [queue, setQueue] = useState<AiConfirmRequest[]>([]);
  const [answers, setAnswers] = useState(0);
  const [settled, setSettled] = useState(0);

  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    listen(CONFIRM_EVENT, (event) => {
      const request = requestSchema.safeParse(event.payload);
      if (request.success) setQueue((current) => [...current, request.data]);
    }).then(
      (stop) => { if (disposed) stop(); else unlisten = stop; },
      (cause: unknown) => console.error("Rückfragen der KI können nicht empfangen werden.", cause),
    );
    return () => { disposed = true; unlisten?.(); };
  }, []);

  useEffect(() => {
    if (!answers) return;
    const timer = setTimeout(() => setSettled(answers), PAUSE_AFTER_ANSWER_MS);
    return () => clearTimeout(timer);
  }, [answers]);

  const request = queue[0] ?? null;
  const locked = answers !== settled;

  function answer(approve: boolean) {
    if (!request || (approve && locked)) return;
    setAnswers((count) => count + 1);
    setQueue((current) => current.filter((entry) => entry.id !== request.id));
    invoke<boolean>("ai_confirm", { id: request.id, approve }).then(
      (delivered) => { if (approve && !delivered) toast.error(EXPIRED); },
      (cause: unknown) => console.error("Die Antwort auf die Rückfrage ist nicht angekommen.", cause),
    );
  }

  return { request, locked, answer };
}
