import { useProjectStore } from "@/stores/project-store";
import { samePath } from "./studio-lists";

export function watchStudioProject(project: string, onRenamed: (path: string) => void, onReplaced: () => void) {
  let expected = project;
  let epoch: number | null = null;
  const check = ({ path, epoch: current }: ReturnType<typeof useProjectStore.getState>) => {
    if (samePath(path, expected)) { epoch = current; return; }
    if (epoch === null) return;
    if (path !== null && current === epoch) {
      expected = path;
      onRenamed(path);
      return;
    }
    epoch = null;
    onReplaced();
  };
  check(useProjectStore.getState());
  return useProjectStore.subscribe(check);
}
