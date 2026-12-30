import { setStudioToolbar } from "./lib/studio-frame-store";
import { StudioThreadTitle } from "./StudioThreadTitle";
import type { StudioThreadBarProps } from "./types/studio-frame";

export function StudioThreadBar({ inert }: StudioThreadBarProps) {
  return <div className="studio-topbar studio-thread-bar" data-tauri-drag-region inert={inert}>
    <StudioThreadTitle />
    <div ref={setStudioToolbar} className="app-header-editor" />
  </div>;
}
