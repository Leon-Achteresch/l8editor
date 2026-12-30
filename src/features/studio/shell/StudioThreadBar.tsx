import { setStudioToolbar } from "./lib/studio-frame-store";
import { StudioThreadTitle } from "./StudioThreadTitle";

export function StudioThreadBar() {
  return <div className="studio-topbar studio-thread-bar" data-tauri-drag-region>
    <StudioThreadTitle />
    <div ref={setStudioToolbar} className="app-header-editor" />
  </div>;
}
