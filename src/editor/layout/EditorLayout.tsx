import "./editor-layout.css";
import type { CSSProperties } from "react";
import { PanelBoundary } from "@/features/errors/panel-boundary";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { usePersistedLayout } from "./hooks/use-persisted-layout";
import { useStackedLayout } from "./hooks/use-stacked-layout";
import type { EditorLayoutProps } from "./types/editor-layout";

const LIBRARY_WIDTH = { defaultSize: 272, minSize: 248, maxSize: "40%" } as const;
const VIEWER_MIN_WIDTH = 320;
const INSPECTOR_WIDTH = { defaultSize: 304, minSize: 248, maxSize: "40%" } as const;
const MAIN_MIN_WIDTH = 520;
const STAGE_HEIGHT = { defaultSize: "56%", minSize: 220 } as const;
const TIMELINE_HEIGHT = { defaultSize: "44%", minSize: 160 } as const;
const CLIPPED_PANE: CSSProperties = { overflow: "hidden" };

export function EditorLayout({ library, viewer, inspector, timeline, groups }: EditorLayoutProps) {
  const stacked = useStackedLayout();
  const columns = usePersistedLayout("l8-editor-layout-columns");
  const rows = usePersistedLayout("l8-editor-layout-rows");
  const stage = usePersistedLayout("l8-editor-layout-stage");

  return (
    <div className="editor-layout">
      <ResizablePanelGroup {...columns} groupRef={groups?.columns} orientation="horizontal" disabled={stacked} className="editor-layout-columns">
        <ResizablePanel id="editor-layout-main" minSize={MAIN_MIN_WIDTH} style={CLIPPED_PANE}>
          <ResizablePanelGroup {...rows} groupRef={groups?.rows} orientation="vertical" disabled={stacked} className="editor-layout-rows">
            <ResizablePanel id="editor-layout-stage" {...STAGE_HEIGHT} style={CLIPPED_PANE}>
              <ResizablePanelGroup {...stage} groupRef={groups?.stage} orientation="horizontal" disabled={stacked} className="editor-layout-stage">
                <ResizablePanel id="editor-layout-project" {...LIBRARY_WIDTH} groupResizeBehavior="preserve-pixel-size" className="editor-layout-pane" style={CLIPPED_PANE}>
                  <PanelBoundary name="Bibliothek">{library}</PanelBoundary>
                </ResizablePanel>
                <ResizableHandle disabled={stacked} className="editor-layout-separator" aria-label="Breite Bibliothek" />
                <ResizablePanel id="editor-layout-viewer" minSize={VIEWER_MIN_WIDTH} className="editor-layout-pane" style={CLIPPED_PANE}>
                  <PanelBoundary name="Vorschau">{viewer}</PanelBoundary>
                </ResizablePanel>
              </ResizablePanelGroup>
            </ResizablePanel>
            <ResizableHandle disabled={stacked} className="editor-layout-separator" aria-label="Höhe Timeline" />
            <ResizablePanel id="editor-layout-timeline" {...TIMELINE_HEIGHT} className="editor-layout-pane" style={CLIPPED_PANE}>
              <PanelBoundary name="Timeline">{timeline}</PanelBoundary>
            </ResizablePanel>
          </ResizablePanelGroup>
        </ResizablePanel>
        <ResizableHandle disabled={stacked} className="editor-layout-separator" aria-label="Breite Inspector" />
        <ResizablePanel id="editor-layout-inspector" {...INSPECTOR_WIDTH} groupResizeBehavior="preserve-pixel-size" className="editor-layout-pane" style={CLIPPED_PANE}>
          <PanelBoundary name="Inspector">{inspector}</PanelBoundary>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}
