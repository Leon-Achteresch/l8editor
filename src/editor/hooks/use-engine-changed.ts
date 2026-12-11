import { isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect } from "react";

const ENGINE_CHANGED_EVENT = "engine:changed";

export function useEngineChanged(enabled: boolean, onChange: () => void, onError: (cause: unknown) => void) {
  useEffect(() => {
    if (!enabled || !isTauri()) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    listen(ENGINE_CHANGED_EVENT, () => { if (!disposed) onChange(); }).then(
      (stop) => { if (disposed) stop(); else unlisten = stop; },
      (cause: unknown) => { if (!disposed) onError(cause); },
    );
    return () => { disposed = true; unlisten?.(); };
  }, [enabled, onChange, onError]);
}
