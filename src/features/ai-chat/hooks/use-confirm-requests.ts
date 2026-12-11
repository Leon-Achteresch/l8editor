import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect } from "react";
import { z } from "zod";

const CONFIRM_EVENT = "ai:confirm";
const requestSchema = z.object({ id: z.string() });

export function useConfirmRequests() {
  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    const decline = (payload: unknown) => {
      const request = requestSchema.safeParse(payload);
      if (request.success) void invoke("ai_confirm", { id: request.data.id, approve: false });
    };
    listen(CONFIRM_EVENT, (event) => decline(event.payload)).then(
      (stop) => { if (disposed) stop(); else unlisten = stop; },
      (cause: unknown) => console.error("Rückfragen des Agenten können nicht empfangen werden.", cause),
    );
    return () => { disposed = true; unlisten?.(); };
  }, []);
}
