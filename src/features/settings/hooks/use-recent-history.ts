import { isTauri } from "@tauri-apps/api/core";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { engineCall } from "@/editor/lib/engine";
import { parseRecentProjects, RECENT_PROJECTS_KEY } from "@/editor/overview/lib/recent-projects";
import { errorMessage } from "@/lib/error-message";

function readCount() {
  try { return parseRecentProjects(localStorage.getItem(RECENT_PROJECTS_KEY)).length; }
  catch { return 0; }
}

export function useRecentHistory() {
  const [count, setCount] = useState(readCount);
  const clear = async () => {
    try {
      localStorage.removeItem(RECENT_PROJECTS_KEY);
      if (isTauri()) await engineCall("prefs.set", { key: "recentProjects", value: [] });
      window.dispatchEvent(new StorageEvent("storage", { key: RECENT_PROJECTS_KEY }));
      toast.success("Liste geleert.");
    } catch (cause) {
      toast.error(errorMessage(cause, "Liste konnte nicht geleert werden."));
    } finally { setCount(readCount()); }
  };
  return { count, clear };
}
