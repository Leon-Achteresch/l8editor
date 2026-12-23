import { useEffect, useEffectEvent } from "react";
import { toast } from "@/lib/toast";
import { errorMessage } from "@/lib/error-message";
import { useBackupRequest } from "@/stores/backup-request-store";
import { restoreBackup } from "../lib/restore-backup";
import type { EditorSessionProps } from "../types/editor-session";

export function useBackupRequests({ snapshot, execute }: Pick<EditorSessionProps, "snapshot" | "execute">) {
  const requested = useBackupRequest((state) => state.requested);
  const connected = snapshot !== null;
  const open = useEffectEvent(async () => {
    const backup = useBackupRequest.getState().take();
    if (!backup) return;
    try { await restoreBackup(execute, backup); }
    catch (cause) { toast.error(errorMessage(cause, "Die Sicherung konnte nicht geöffnet werden.")); }
  });
  useEffect(() => { if (connected && requested) void open(); }, [connected, requested]);
}
