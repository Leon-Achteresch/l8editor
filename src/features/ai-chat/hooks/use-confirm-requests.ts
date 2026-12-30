import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { useAiActivityStore } from "@/stores/ai-activity-store";
import { CONFIRM_EVENT, confirmRequestSchema } from "../lib/confirm-schema";
import type { AiConfirmRequest } from "../types/ai-confirm-request";

const PAUSE_AFTER_ANSWER_MS = 700;
const EXPIRED = "Die Rückfrage blieb eine Minute unbeantwortet. Es wurde nichts ausgeführt.";

export function useConfirmRequests() {
  const [queue, setQueue] = useState<AiConfirmRequest[]>([]);
  const [answers, setAnswers] = useState(0);
  const [settled, setSettled] = useState(0);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    const running = timers.current;
    listen(CONFIRM_EVENT, (event) => {
      const request = confirmRequestSchema.safeParse(event.payload);
      if (!request.success || (request.data.origin !== "mcp" && (request.data.thread || useAiActivityStore.getState().owner === "studio"))) return;
      const { id, expires_in_ms } = request.data;
      setQueue((current) => [...current, request.data]);
      running.set(id, setTimeout(() => {
        running.delete(id);
        setAnswers((count) => count + 1);
        setQueue((current) => current.filter((entry) => entry.id !== id));
        toast.error(EXPIRED);
      }, expires_in_ms));
    }).then(
      (stop) => { if (disposed) stop(); else unlisten = stop; },
      (cause: unknown) => console.error("Rückfragen der KI können nicht empfangen werden.", cause),
    );
    return () => { disposed = true; unlisten?.(); running.forEach(clearTimeout); running.clear(); };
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
    clearTimeout(timers.current.get(request.id));
    timers.current.delete(request.id);
    setAnswers((count) => count + 1);
    setQueue((current) => current.filter((entry) => entry.id !== request.id));
    invoke<boolean>("ai_confirm", { id: request.id, approve }).then(
      (delivered) => { if (approve && !delivered) toast.error(EXPIRED); },
      (cause: unknown) => console.error("Die Antwort auf die Rückfrage ist nicht angekommen.", cause),
    );
  }

  return { request, locked, answer };
}
