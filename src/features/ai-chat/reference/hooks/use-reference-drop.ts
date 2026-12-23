import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { useEffect, useEffectEvent, useState } from "react";
import { droppedReference } from "../lib/reference-drop";

export function useReferenceDrop(enabled: boolean, onDrop: (path: string) => void) {
  const [over, setOver] = useState(false);
  const drop = useEffectEvent(onDrop);

  useEffect(() => {
    if (!enabled || !isTauri()) return;
    let dragged: string[] = [];
    let disposed = false;
    const subscription = getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (disposed) return;
      if (payload.type === "enter" || payload.type === "drop") dragged = payload.paths;
      const path = payload.type === "leave" ? null : droppedReference(dragged, payload.position);
      setOver(path !== null && payload.type !== "drop");
      if (payload.type === "drop" && path) drop(path);
    });
    subscription.catch((reason: unknown) => console.error("Dateien lassen sich nicht in den Chat ziehen.", reason));
    return () => {
      disposed = true;
      setOver(false);
      subscription.then((unlisten) => unlisten(), () => undefined);
    };
  }, [enabled]);

  return over;
}
