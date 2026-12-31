import { useProjectStore } from "@/stores/project-store";
import { samePath } from "../lib/studio-lists";
import { useStudioStore } from "../lib/studio-store";
import { setStudioToolbar } from "./lib/studio-frame-store";
import { studioTarget } from "./lib/studio-target";
import { StudioThreadTitle } from "./StudioThreadTitle";
import type { StudioThreadBarProps } from "./types/studio-frame";

export function StudioThreadBar({ inert }: StudioThreadBarProps) {
  const split = useStudioStore((state) => state.beside !== null);
  const open = useProjectStore((state) => state.path);
  const elsewhere = useStudioStore((state) => (state.projectsStatus !== "loading" || state.activeThreadId !== null) && !samePath(studioTarget(state)?.path ?? null, open));
  return <div className="studio-topbar studio-thread-bar" data-split={split || undefined} data-tauri-drag-region inert={inert}>
    {!split && <StudioThreadTitle />}
    <div ref={setStudioToolbar} className="app-header-editor" inert={elsewhere} />
  </div>;
}
