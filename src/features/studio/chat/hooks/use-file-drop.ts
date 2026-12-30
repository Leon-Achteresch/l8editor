import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { useEffect, useEffectEvent, useState } from "react";
import { isProjectFile } from "@/features/desktop/lib/project-files";

export function useFileDrop(enabled: boolean, onDrop: (paths: string[]) => void) {
  const [over, setOver] = useState(false);
  const drop = useEffectEvent(onDrop);
  useEffect(() => {
    if (!enabled || !isTauri()) return;
    let disposed = false;
    const subscription = getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (disposed || payload.type === "over") return;
      const paths = payload.type === "leave" ? [] : payload.paths;
      const taken = paths.length > 0 && !paths.some(isProjectFile);
      setOver(taken && payload.type === "enter");
      if (taken && payload.type === "drop") drop(paths);
    });
    subscription.catch((cause: unknown) => console.error("Dateien lassen sich nicht in den Chat ziehen.", cause));
    return () => {
      disposed = true;
      setOver(false);
      subscription.then((unlisten) => unlisten(), () => undefined);
    };
  }, [enabled]);
  return over;
}
