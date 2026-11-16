import { EditorLayout } from "../EditorLayout";
import { LayoutProfilesPopover } from "../LayoutProfilesPopover";
import { useLayoutProfiles } from "../hooks/use-layout-profiles";
import { EditorToolbar } from "../../shell/EditorToolbar";

export function LayoutProfilesWorkspace() {
  const profiles = useLayoutProfiles(true);
  return <main className="editor studio-editor" style={{ display: "flex", flexDirection: "column", height: "100dvh" }}>
    <EditorToolbar name="Größenprofile · Testdaten" busy={false} active canUndo={false} canRedo={false} onUndo={() => {}} onRedo={() => {}} onExport={() => {}} layoutProfiles={<LayoutProfilesPopover controller={profiles} />} />
    <EditorLayout groups={profiles.groups}
      library={<section className="studio-panel" aria-label="Bibliothek"><h2>Bibliothek</h2><p>Synthetische Testinhalte</p></section>}
      viewer={<section className="studio-panel" aria-label="Vorschau"><h2>Vorschau</h2></section>}
      inspector={<section className="studio-panel" aria-label="Inspector"><h2>Inspector</h2></section>}
      timeline={<section className="studio-panel" aria-label="Timeline"><h2>Timeline</h2></section>}
    />
  </main>;
}
