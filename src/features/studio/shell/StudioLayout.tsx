import { m } from "motion/react";
import type { KeyboardEvent } from "react";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { PanelBoundary } from "@/features/errors/panel-boundary";
import { usesMacWindowHeader } from "@/features/shell/lib/window-platform";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { useStudioStore } from "../lib/studio-store";
import { useStudioColumns } from "./hooks/use-studio-columns";
import { containKeys } from "./lib/contain-keys";
import { keepSelectValue, startTyping } from "./lib/start-typing";
import { setStudioFooter } from "./lib/studio-frame-store";
import { StudioThreadBar } from "./StudioThreadBar";
import type { StudioLayoutProps } from "./types/studio-layout";
import "./studio-frame.css";
import "./studio-layout.css";

const SIDEBAR_WIDTH = { defaultSize: 264, minSize: 252, maxSize: 400 } as const;
const MAC_SIDEBAR_WIDTH = { defaultSize: 312, minSize: 312, maxSize: 420 } as const;
const CONVERSATION_WIDTH = { minSize: 360 } as const;
const TWO_CHATS_WIDTH = { minSize: 641 } as const;
const PREVIEW_WIDTH = { defaultSize: "46%", minSize: 420 } as const;

export function StudioLayout({ narrow, sidebar, conversation, preview, maximized, onKeys }: StudioLayoutProps) {
  const { reveal } = useMotionFeedback();
  const split = useStudioStore((state) => state.beside !== null);
  const beside = Boolean(preview) && !narrow;
  const covered = Boolean(preview) && narrow;
  const columns = useStudioColumns(["studio-sidebar", "studio-conversation", "studio-preview"].filter((id) => id === "studio-conversation" || (id === "studio-sidebar" ? Boolean(sidebar) : beside)));
  const onKeyDown = (event: KeyboardEvent) => {
    onKeys(event);
    startTyping(event);
    containKeys(event);
  };
  const previewPane = <m.div {...reveal} className="studio-preview-pane" data-maximized={maximized || undefined}><PanelBoundary name="Vorschau">{preview}</PanelBoundary></m.div>;
  return <div className="studio-layout" data-list={sidebar ? "open" : "closed"} data-panel={beside ? "beside" : covered ? "over" : "closed"} data-maximized={maximized || undefined} onKeyDownCapture={keepSelectValue}>
    <ResizablePanelGroup {...columns} orientation="horizontal" className="studio-layout-columns">
      {sidebar && <>
        <ResizablePanel id="studio-sidebar" {...(usesMacWindowHeader() ? MAC_SIDEBAR_WIDTH : SIDEBAR_WIDTH)} groupResizeBehavior="preserve-pixel-size" className="studio-layout-pane">
          <m.nav {...reveal} className="studio-sidebar-pane" aria-label="Chatliste" tabIndex={-1} inert={maximized} onKeyDown={onKeyDown}>
            <div className="studio-topbar" data-tauri-drag-region />
            <PanelBoundary name="Chatliste">{sidebar}</PanelBoundary>
            <div ref={setStudioFooter} className="studio-sidebar-footer" />
          </m.nav>
        </ResizablePanel>
        <ResizableHandle className="studio-layout-separator" aria-label="Breite Chatliste" inert={maximized} disabled={maximized} />
      </>}
      <ResizablePanel id="studio-conversation" {...(split ? TWO_CHATS_WIDTH : CONVERSATION_WIDTH)} className="studio-layout-pane">
        <StudioThreadBar inert={maximized} />
        <div className="studio-main">
          <section className="studio-panel studio-conversation-pane" aria-label="Gespräch" tabIndex={-1} inert={covered || maximized} onKeyDown={onKeyDown}><PanelBoundary name="Gespräch">{conversation}</PanelBoundary></section>
          {covered && previewPane}
        </div>
      </ResizablePanel>
      {beside && <>
        <ResizableHandle className="studio-layout-separator" aria-label="Breite Vorschau" inert={maximized} disabled={maximized} />
        <ResizablePanel id="studio-preview" {...PREVIEW_WIDTH} className="studio-layout-pane">{previewPane}</ResizablePanel>
      </>}
    </ResizablePanelGroup>
  </div>;
}
