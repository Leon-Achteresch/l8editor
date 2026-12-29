import { m } from "motion/react";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { PanelBoundary } from "@/features/errors/panel-boundary";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { useStudioColumns } from "./hooks/use-studio-columns";
import { containKeys } from "./lib/contain-keys";
import type { StudioLayoutProps } from "./types/studio-layout";
import "./studio-layout.css";

const SIDEBAR_WIDTH = { defaultSize: 264, minSize: 220, maxSize: 400 } as const;
const CONVERSATION_WIDTH = { minSize: 340 } as const;
const PREVIEW_WIDTH = { defaultSize: "48%", minSize: 380 } as const;

export function StudioLayout({ narrow, sidebar, conversation, preview }: StudioLayoutProps) {
  const { reveal } = useMotionFeedback();
  const beside = Boolean(preview) && !narrow;
  const covered = Boolean(preview) && narrow;
  const columns = useStudioColumns(["studio-sidebar", "studio-conversation", "studio-preview"].filter((id) => id === "studio-conversation" || (id === "studio-sidebar" ? Boolean(sidebar) : beside)));
  const previewPane = <m.div {...reveal} className="studio-preview-pane"><PanelBoundary name="Vorschau">{preview}</PanelBoundary></m.div>;
  return <div className="studio-layout">
    <ResizablePanelGroup {...columns} orientation="horizontal" className="studio-layout-columns">
      {sidebar && <>
        <ResizablePanel id="studio-sidebar" {...SIDEBAR_WIDTH} groupResizeBehavior="preserve-pixel-size" className="studio-layout-pane">
          <m.nav {...reveal} className="studio-sidebar-pane" aria-label="Chatliste" tabIndex={-1} onKeyDown={containKeys}><PanelBoundary name="Chatliste">{sidebar}</PanelBoundary></m.nav>
        </ResizablePanel>
        <ResizableHandle className="studio-layout-separator" aria-label="Breite Chatliste" />
      </>}
      <ResizablePanel id="studio-conversation" {...CONVERSATION_WIDTH} className="studio-layout-pane">
        <section className="studio-panel studio-conversation-pane" aria-label="Gespräch" tabIndex={-1} inert={covered} onKeyDown={containKeys}><PanelBoundary name="Gespräch">{conversation}</PanelBoundary></section>
        {covered && previewPane}
      </ResizablePanel>
      {beside && <>
        <ResizableHandle className="studio-layout-separator" aria-label="Breite Vorschau" />
        <ResizablePanel id="studio-preview" {...PREVIEW_WIDTH} className="studio-layout-pane">{previewPane}</ResizablePanel>
      </>}
    </ResizablePanelGroup>
  </div>;
}
