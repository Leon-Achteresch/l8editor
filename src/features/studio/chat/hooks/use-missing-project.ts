import { open } from "@tauri-apps/plugin-dialog";
import { PROJECT_EXTENSIONS } from "@/features/desktop/lib/project-files";
import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";
import { activeThread } from "../../lib/studio-active";
import { useStudioStore } from "../../lib/studio-store";

export function useMissingProject() {
  const moveProject = useStudioStore((state) => state.moveProject);
  const forkVersion = useStudioStore((state) => state.forkVersion);
  const last = useStudioStore((state) => activeThread(state)?.versions.at(-1)?.id ?? null);

  async function choose() {
    const missing = activeThread(useStudioStore.getState());
    if (!missing?.project) return;
    try {
      const path = await open({ title: "Projektdatei wählen", filters: [{ name: "L8 Projekt", extensions: [...PROJECT_EXTENSIONS] }], multiple: false, directory: false });
      if (!path) return;
      await moveProject(missing.project, path);
      const { activeThreadId, retry, dismissProblem } = useStudioStore.getState();
      if (activeThreadId !== missing.id) return;
      if (missing.queue.some((message) => message.state === "failed")) retry();
      else dismissProblem();
    } catch (cause) { toast.error(errorMessage(cause, "Die Dateiauswahl ließ sich nicht öffnen.")); }
  }

  return { choose: () => void choose(), goOn: last === null ? null : () => void forkVersion(last) };
}
