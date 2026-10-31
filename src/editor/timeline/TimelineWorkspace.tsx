import { Film, List, Menu } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Timeline } from "../timeline";
import { LayerTimeline } from "./LayerTimeline";
import { RenderQueuePanel } from "./RenderQueuePanel";
import type { TimelineWorkspaceProps } from "./types/workspace";
import "./layer-timeline.css";

export function TimelineWorkspace({ view: tab, onViewChange: setTab, ...props }: TimelineWorkspaceProps) {
  return <Tabs className="timeline-workspace" value={tab} onValueChange={(value) => { if (value === "layers" || value === "tracks" || value === "render") setTab(value); }}>
    <TabsList className="timeline-panel-tabs" aria-label="Timeline-Ansichten">
      <TabsTrigger value="layers">{props.comp?.name ?? "Timeline"}<Menu size={12} aria-hidden="true" /></TabsTrigger>
      <TabsTrigger value="render">Renderliste</TabsTrigger>
      <TabsTrigger className="timeline-tracks-tab" value="tracks"><Film size={12} aria-hidden="true" />Spuren</TabsTrigger>
      <List size={12} aria-hidden="true" className="timeline-panel-icon" />
    </TabsList>
    <TabsContent className="timeline-tab-panel" value="layers"><LayerTimeline {...props} /></TabsContent>
    <TabsContent className="timeline-tab-panel" value="tracks"><Timeline {...props} /></TabsContent>
    <TabsContent className="timeline-tab-panel" value="render"><RenderQueuePanel comp={props.comp} busy={props.busy} execute={props.execute} revision={props.revision} /></TabsContent>
  </Tabs>;
}
