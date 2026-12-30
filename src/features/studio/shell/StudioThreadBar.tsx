import { useStudioStore } from "../lib/studio-store";
import { setStudioToolbar } from "./lib/studio-frame-store";
import { StudioThreadTitle } from "./StudioThreadTitle";
import type { StudioThreadBarProps } from "./types/studio-frame";

export function StudioThreadBar({ inert }: StudioThreadBarProps) {
  const split = useStudioStore((state) => state.beside !== null);
  return <div className="studio-topbar studio-thread-bar" data-split={split || undefined} data-tauri-drag-region inert={inert}>
    {!split && <StudioThreadTitle />}
    <div ref={setStudioToolbar} className="app-header-editor" />
  </div>;
}
