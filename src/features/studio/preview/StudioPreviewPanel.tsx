import { Maximize2, Minimize2, PanelBottom } from "lucide-react";
import { SelectionIndicator } from "@/components/motion/selection-indicator";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { activeThread } from "../lib/studio-active";
import { useStudioStore } from "../lib/studio-store";
import { usePanelSize } from "../shell/hooks/use-panel-size";
import { useStudioLayoutStore } from "../shell/lib/studio-layout-store";
import { StudioPreview } from "./StudioPreview";
import { StudioVersionGallery } from "./StudioVersionGallery";
import type { StudioPreviewProps } from "./types/studio-preview";
import "./studio-panel.css";

const TABS = [{ id: "video", label: "Video" }, { id: "versions", label: "Versionen" }] as const;

export function StudioPreviewPanel(props: StudioPreviewProps) {
  const tab = useStudioLayoutStore((state) => state.tab);
  const { maximized, timeline, toggleTimeline, toggleSize } = usePanelSize();
  const versions = useStudioStore((state) => activeThread(state)?.versions.length ?? 0);
  return <div className="studio-side">
    <header className="studio-topbar studio-side-bar" data-tauri-drag-region>
      <div className="studio-side-tabs" role="group" aria-label="Rechtes Feld">
        {TABS.map(({ id, label }) => <Button key={id} variant="ghost" aria-pressed={tab === id} onClick={() => useStudioLayoutStore.setState({ tab: id })}>
          {tab === id && <SelectionIndicator layoutId="studio-side-tab" />}{label}{id === "versions" && versions > 0 && <small>{versions}</small>}
        </Button>)}
      </div>
      <div className="studio-side-tools">
        {tab === "video" && <IconButton size="icon-sm" icon={<PanelBottom size={16} strokeWidth={1.75} />} title="Timeline" tooltip={timeline ? "Timeline ausblenden" : "Timeline einblenden"} aria-pressed={timeline} onClick={toggleTimeline} />}
        <IconButton size="icon-sm" icon={maximized ? <Minimize2 size={15} strokeWidth={1.75} /> : <Maximize2 size={15} strokeWidth={1.75} />} title={maximized ? "Video verkleinern" : "Video maximieren"} tooltip={maximized ? "Gespräch wieder zeigen" : "Das Video füllt das Fenster"} onClick={toggleSize} />
      </div>
    </header>
    <div className="studio-side-body">
      <div className="studio-side-video" inert={tab !== "video"}><StudioPreview {...props} /></div>
      {tab === "versions" && <StudioVersionGallery />}
    </div>
  </div>;
}
