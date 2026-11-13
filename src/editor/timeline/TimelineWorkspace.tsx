import { propertyFilterLabel } from "../inspector/lib/property-filter-label";
import { LayerCreationMenu } from "./LayerCreationMenu";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TrackTimeline } from "./TrackTimeline";
import { LayerTimeline } from "./LayerTimeline";
import { RenderQueuePanel } from "./RenderQueuePanel";
import type { TimelineWorkspaceProps } from "./types/workspace";
import "./layer-timeline.css";
import "./cut-tool.css";

export function TimelineWorkspace({ view: tab, onViewChange: setTab, onClearFilter, cutTool, ...props }: TimelineWorkspaceProps) {
  const cut = { cutMode: cutTool.cutMode, pendingCut: cutTool.pendingCut, onCut: cutTool.onCut };
  const [toolsSlot, setToolsSlot] = useState<HTMLDivElement | null>(null);
  return <Tabs className="timeline-workspace studio-panel" value={tab} onValueChange={(value) => { if (value === "layers" || value === "tracks" || value === "render") setTab(value); }}>
    <header className="studio-panel-bar timeline-workspace-bar">
      <TabsList className="timeline-panel-tabs" aria-label="Timeline-Ansichten">
        <TabsTrigger value="layers">Ebenen</TabsTrigger>
        <TabsTrigger value="tracks">Spuren</TabsTrigger>
        <TabsTrigger value="render">Renderliste</TabsTrigger>
      </TabsList>
      <div className="timeline-workspace-tools" ref={setToolsSlot} />
      <div className="timeline-workspace-actions" role="toolbar" aria-label="Timeline-Aktionen">
        {props.propertyFilter && <Button size="xs" variant="secondary" onClick={onClearFilter} aria-label="Eigenschaftenfilter zurücksetzen">{propertyFilterLabel(props.propertyFilter)} · Alle anzeigen</Button>}
        <LayerCreationMenu busy={props.busy || !props.comp} execute={props.execute} />
      </div>
    </header>
    <TabsContent className="timeline-tab-panel" value="layers" forceMount><LayerTimeline {...props} clock={tab === "layers" ? props.clock : undefined} toolsSlot={toolsSlot} toolsHidden={tab !== "layers"} {...cut} /></TabsContent>
    <TabsContent className="timeline-tab-panel" value="tracks" forceMount><TrackTimeline {...props} clock={tab === "tracks" ? props.clock : undefined} {...cut} /></TabsContent>
    <TabsContent className="timeline-tab-panel" value="render" forceMount><RenderQueuePanel active={tab === "render"} comp={props.comp} busy={props.busy} execute={props.execute} revision={props.revision} /></TabsContent>
  </Tabs>;
}
