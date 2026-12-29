import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect } from "react";
import { openedFilesSchema } from "@/editor/handover/lib/handover-schema";
import { dispatchDesktopCommand } from "../lib/editor-commands";

const OPENED_EVENT = "desktop:opened";

export function useOpenedFiles(active: boolean) {
  useEffect(() => {
    if (!active || !isTauri()) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    const report = (cause: unknown) => console.error("Die geöffnete Datei konnte nicht übernommen werden.", cause);
    const take = async () => {
      const paths = openedFilesSchema.parse(await invoke<unknown>("handover_opened"));
      for (const path of paths) dispatchDesktopCommand("file.open", { path });
    };
    listen(OPENED_EVENT, () => { if (!disposed) take().catch(report); }).then(
      (stop) => { if (disposed) stop(); else { unlisten = stop; take().catch(report); } },
      report,
    );
    return () => { disposed = true; unlisten?.(); };
  }, [active]);
}
