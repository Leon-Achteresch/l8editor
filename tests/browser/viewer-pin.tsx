import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Button } from "../../src/components/ui/button";
import { MotionProvider } from "../../src/providers/motion-provider";
import { SharedTooltipProvider } from "../../src/components/interaction/SharedTooltipProvider";
import { useEditorWorkspace } from "../../src/editor/hooks/use-editor-workspace";
import { CompositionViewer } from "../../src/editor/viewer/CompositionViewer";
import { PreviewControls } from "../../src/editor/viewer/PreviewControls";
import { Inspector } from "../../src/editor/inspector/Inspector";
import { installViewerPinFixture } from "./lib/viewer-pin-fixture";
import "../../src/App.css";
import "../../src/editor/workspace.css";

function ViewerPinFixture() {
  const workspace = useEditorWorkspace();
  const { snapshot, frame, execute, busy, pinnedAway, propertyContext, selectedLayer, surface, playing, clock, togglePlayback } = workspace;
  const comp = snapshot?.comp ?? null;
  return <main className="editor studio-editor mx-auto max-w-4xl p-4">
    <h1>N31 · Viewer mit synthetischen Testdaten</h1>
    <div className="my-3 flex flex-wrap gap-2">
      <Button size="sm" variant="outline" disabled={!comp || busy} onClick={() => { void execute("layer.openSource"); }}>Unterkomposition öffnen</Button>
      <Button size="sm" variant="outline" disabled={!snapshot?.viewerPin || busy} onClick={() => { void execute("project.delete", { items: [1] }); }}>Master entfernen</Button>
      <Button size="sm" variant="outline" disabled={!comp || busy} onClick={() => { void execute("file.newProject"); }}>Projekt wechseln</Button>
    </div>
    <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_16rem]">
      <section aria-label="Kompositionsvorschau" className="composition-panel studio-panel min-w-0 h-80">
        <CompositionViewer comp={comp} pin={snapshot?.viewerPin} frame={frame} busy={busy} execute={execute}
          generation={workspace.projectGeneration} revision={workspace.previewRevision}
          onCreate={() => {}} onDemo={() => {}} playback={surface} />
        <PreviewControls comp={comp} pinnedAway={pinnedAway} time={snapshot?.project.time ?? 0} clock={clock}
          busy={busy} playing={playing} execute={execute} onPlayback={togglePlayback} />
      </section>
      <Inspector tree={snapshot?.layer?.properties ?? null} context={propertyContext} name={selectedLayer?.name}
        composition={null} tab="properties" onTabChange={() => {}} />
    </div>
  </main>;
}

installViewerPinFixture();
const root = document.getElementById("root");
if (!root) throw new Error("Testwurzel fehlt.");
createRoot(root).render(<MotionProvider><QueryClientProvider client={new QueryClient()}><SharedTooltipProvider>
  <ViewerPinFixture />
</SharedTooltipProvider></QueryClientProvider></MotionProvider>);
