import { open } from "@tauri-apps/plugin-dialog";
import { PROJECT_EXTENSIONS } from "@/features/desktop/lib/project-files";
import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";
import { activeThread } from "../../lib/studio-active";
import { useStudioStore } from "../../lib/studio-store";
import { useStudioChat } from "../lib/studio-pane";

export function useMissingProject() {
  const moveProject = useStudioChat((state) => state.moveProject);
  const forkVersion = useStudioChat((state) => state.forkVersion);
  const last = useStudioChat((state) => activeThread(state)?.versions.at(-1)?.id ?? null);

  async function choose() {
    const missing = activeThread(useStudioStore.getState());
    if (!missing?.project) return;
    try {
      const path = await open({ title: "Projektdatei wählen", filters: [{ name: "L8 Projekt", extensions: [...PROJECT_EXTENSIONS] }], multiple: false, directory: false });
      if (!path) return;
      await moveProject(missing.project, path);
      const now = activeThread(useStudioStore.getState());
      if (now?.id === missing.id && now.queue.length > 0) useStudioStore.getState().resumeQueue();
    } catch (cause) { toast.error(errorMessage(cause, "Die Dateiauswahl ließ sich nicht öffnen.")); }
  }

  return { choose: () => void choose(), goOn: last === null ? null : () => void forkVersion(last) };
}
