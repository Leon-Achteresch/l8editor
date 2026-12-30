import { useStudioStore } from "../lib/studio-store";
import { setStudioToolbar } from "./lib/studio-frame-store";
import { StudioThreadTitle } from "./StudioThreadTitle";

export function StudioThreadBar() {
  const split = useStudioStore((state) => state.beside !== null);
  return <div className="studio-topbar studio-thread-bar" data-split={split || undefined} data-tauri-drag-region>
    {!split && <StudioThreadTitle />}
    <div ref={setStudioToolbar} className="app-header-editor" />
  </div>;
}
