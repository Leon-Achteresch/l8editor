import { LayerCreationMenu } from "../LayerCreationMenu";
import { TimelineTools } from "./TimelineTools";
import { useTimelineCutTool } from "./hooks/use-timeline-cut-tool";
import { Film, List, Menu } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Timeline } from "../timeline";
import { LayerTimeline } from "./LayerTimeline";
import { RenderQueuePanel } from "./RenderQueuePanel";
import type { TimelineWorkspaceProps } from "./types/workspace";
import "./layer-timeline.css";
import "./cut-tool.css";

export function TimelineWorkspace({ view: tab, onViewChange: setTab, ...props }: TimelineWorkspaceProps) {
  const tool = useTimelineCutTool({ ...props, view: tab, onViewChange: setTab });
  return <Tabs className="timeline-workspace" value={tab} onValueChange={(value) => { if (value === "layers" || value === "tracks" || value === "render") setTab(value); }}>
    <TabsList className="timeline-panel-tabs" aria-label="Timeline-Ansichten">
      <TabsTrigger value="layers">{props.comp?.name ?? "Timeline"}<Menu size={12} aria-hidden="true" /></TabsTrigger>
      <TabsTrigger value="render">Renderliste</TabsTrigger>
      <TabsTrigger className="timeline-tracks-tab" value="tracks"><Film size={12} aria-hidden="true" />Spuren</TabsTrigger>
      <List size={12} aria-hidden="true" className="timeline-panel-icon" />
    </TabsList>
    <div className="timeline-workspace-tools">
    <TimelineTools cutMode={tool.cutMode} disabled={!props.comp || tab === "render"} pending={Boolean(tool.pendingCut)} error={tool.error} onSelect={tool.select} onCut={tool.activate} />
    <div className="timeline-workspace-actions" role="toolbar" aria-label="Timeline-Aktionen">
      <LayerCreationMenu busy={props.busy || !props.comp} execute={props.execute} />
    </div>
    </div>
    <TabsContent className="timeline-tab-panel" value="layers" forceMount><LayerTimeline {...props} clock={tab === "layers" ? props.clock : undefined} cutMode={tool.cutMode} pendingCut={tool.pendingCut} onCut={tool.onCut} /></TabsContent>
    <TabsContent className="timeline-tab-panel" value="tracks" forceMount><Timeline {...props} clock={tab === "tracks" ? props.clock : undefined} cutMode={tool.cutMode} pendingCut={tool.pendingCut} onCut={tool.onCut} /></TabsContent>
    <TabsContent className="timeline-tab-panel" value="render"><RenderQueuePanel comp={props.comp} busy={props.busy} execute={props.execute} revision={props.revision} /></TabsContent>
  </Tabs>;
}
