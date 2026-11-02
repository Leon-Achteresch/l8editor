import { IconButton } from "@/components/interaction/IconButton";
import { useTimelineCutTool } from "./hooks/use-timeline-cut-tool";
import { Film, List, Menu, Scissors } from "lucide-react";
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
      <IconButton className="timeline-cut-tool" icon={<Scissors size={14} />} title="Schneiden" tooltip="C: Schneiden · V / Escape: Auswahl" aria-pressed={tool.cutMode} disabled={props.busy || !props.comp || tab === "render"} onClick={tool.toggle} />
      <List size={12} aria-hidden="true" className="timeline-panel-icon" />
    </TabsList>
    <TabsContent className="timeline-tab-panel" value="layers"><LayerTimeline {...props} cutMode={tool.cutMode} onCut={tool.onCut} /></TabsContent>
    <TabsContent className="timeline-tab-panel" value="tracks"><Timeline {...props} cutMode={tool.cutMode} onCut={tool.onCut} /></TabsContent>
    <TabsContent className="timeline-tab-panel" value="render"><RenderQueuePanel comp={props.comp} busy={props.busy} execute={props.execute} revision={props.revision} /></TabsContent>
  </Tabs>;
}
