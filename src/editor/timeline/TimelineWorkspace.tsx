import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { propertyFilterLabel } from "../inspector/lib/property-filter-label";
import { LayerCreationMenu } from "./LayerCreationMenu";
import { useState } from "react";
import type { KeyboardEvent } from "react";
import { useSnapTargets } from "./hooks/use-snap-targets";
import { SnapTargetsContext } from "./lib/snap-context";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TrackTimeline } from "./TrackTimeline";
import { LayerTimeline } from "./LayerTimeline";
import { RenderQueuePanel } from "./RenderQueuePanel";
import { ClipContextMenu } from "../clips/ClipContextMenu";
import type { TimelineView, TimelineWorkspaceProps } from "./types/workspace";
import "./layer-timeline.css";
import "./cut-tool.css";

const FRAME_STEPS: Record<string, string | undefined> = { ArrowLeft: "time.previousFrame", ArrowRight: "time.nextFrame" };

export function TimelineWorkspace({ view: tab, onViewChange: setTab, onClearFilter, cutTool, commands = [], onCommand = () => {}, ...props }: TimelineWorkspaceProps) {
  const cut = { cutMode: cutTool.cutMode, pendingCut: cutTool.pendingCut, onCut: cutTool.onCut };
  const [toolsSlot, setToolsSlot] = useState<HTMLDivElement | null>(null);
  const [visited, setVisited] = useState<readonly TimelineView[]>([tab]);
  if (!visited.includes(tab)) setVisited([...visited, tab]);
  const snapTargets = useSnapTargets(props.comp, props.time);
  const menu = { comp: props.comp, selectedLayers: props.selectedLayers, commands, busy: props.busy, execute: props.execute, onCommand };
  const stepFrame = (event: KeyboardEvent<HTMLDivElement>) => {
    const command = FRAME_STEPS[event.key];
    if (!command || event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    void props.execute(command);
  };
  return <SnapTargetsContext value={snapTargets}><Tabs tabIndex={-1} onKeyDown={stepFrame} className="timeline-workspace studio-panel" value={tab} onValueChange={(value) => { if (value === "layers" || value === "tracks" || value === "render") setTab(value); }}>
    <header className="studio-panel-bar timeline-workspace-bar">
      <TabsList className="timeline-panel-tabs" aria-label="Timeline-Ansichten">
        <TabsTrigger value="layers" {...guideAnchor("timeline.layers")}><GlossaryTerm>Ebenen</GlossaryTerm></TabsTrigger>
        <TabsTrigger value="tracks"><GlossaryTerm>Spuren</GlossaryTerm></TabsTrigger>
        <TabsTrigger value="render"><GlossaryTerm>Renderliste</GlossaryTerm></TabsTrigger>
      </TabsList>
      <div className="timeline-workspace-tools" ref={setToolsSlot} />
      <div className="timeline-workspace-actions" role="toolbar" aria-label="Timeline-Aktionen">
        {props.propertyFilter && <Button size="xs" variant="secondary" onClick={onClearFilter} aria-label="Eigenschaftenfilter zurücksetzen">{propertyFilterLabel(props.propertyFilter)} · Alle anzeigen</Button>}
        <LayerCreationMenu busy={props.busy || !props.comp} execute={props.execute} comp={props.comp} layer={props.comp?.layers.find(layer => layer.id === props.selectedLayers[0])} />
      </div>
    </header>
    <TabsContent className="timeline-tab-panel" value="layers" forceMount>
      {visited.includes("layers") && <ClipContextMenu {...menu}><LayerTimeline {...props} clock={tab === "layers" ? props.clock : undefined} toolsSlot={toolsSlot} active={tab === "layers"} {...cut} /></ClipContextMenu>}
    </TabsContent>
    <TabsContent className="timeline-tab-panel" value="tracks" forceMount>
      {visited.includes("tracks") && <ClipContextMenu {...menu}><TrackTimeline {...props} clock={tab === "tracks" ? props.clock : undefined} toolsSlot={toolsSlot} active={tab === "tracks"} {...cut} /></ClipContextMenu>}
    </TabsContent>
    <TabsContent className="timeline-tab-panel" value="render" forceMount>
      {visited.includes("render") && <RenderQueuePanel active={tab === "render"} comp={props.comp} busy={props.busy} execute={props.execute} revision={props.revision} />}
    </TabsContent>
  </Tabs></SnapTargetsContext>;
}
