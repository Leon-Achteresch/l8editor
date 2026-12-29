import { useMemo } from "react";
import { createPortal } from "react-dom";
import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { AddonSource } from "./addons/AddonSource";
import { LazyAddonsPanel } from "./addons/LazyAddonsPanel";
import { currentAddon } from "./addons/lib/current-addon";
import { ColorPanel } from "./color/ColorPanel";
import { CompositionSettingsPanel } from "./composition/CompositionSettingsPanel";
import { EffectsPanel } from "./effects/EffectsPanel";
import { useEditorVisible } from "./hooks/use-editor-visible";
import { Inspector } from "./inspector/Inspector";
import { filterProperties } from "./inspector/lib/filter-properties";
import { useLayoutProfiles } from "./layout/hooks/use-layout-profiles";
import { EditorLayout } from "./layout/EditorLayout";
import { LayoutProfilesPopover } from "./layout/LayoutProfilesPopover";
import { LibraryPanel } from "./library/LibraryPanel";
import { ProjectWorkspace } from "./project/ProjectWorkspace";
import { RecordingPopover } from "./recording/RecordingPopover";
import { LazyScene3dPanel } from "./scene3d/LazyScene3dPanel";
import { TimelineWorkspace } from "./timeline/TimelineWorkspace";
import { useTimelineCutTool } from "./timeline/hooks/use-timeline-cut-tool";
import { useTimelineViewStates } from "./timeline/hooks/use-timeline-view-states";
import { TimelineViewContext } from "./timeline/lib/timeline-view-context";
import { CompositionViewer } from "./viewer/CompositionViewer";
import { PreviewControls } from "./viewer/PreviewControls";
import "./workspace-cascade.css";
import type { EditorPanelsProps } from "./types/editor-workspace";

export function EditorPanels({ workspace, layoutSlot }: EditorPanelsProps) {
  const {
    execute, snapshot, frame, error, busy, timelineBusy, comp, active, previewRevision, projectGeneration, create, demo,
    scrub, pinnedAway, playing, togglePlayback, surface, clock, cache, previewClock,
    libraryTab, setLibraryTab, timelineView, setTimelineView, inspectorTab, setInspectorTab,
    propertyFilter, clearPropertyFilter, propertyReveal, showAddedProperties, selectedLayer, propertyContext,
    commands, runCommand, recordingOpen, setRecordingOpen, openTool, libraryStage, playFrom, addonDialog,
  } = workspace;
  const { reveal } = useMotionFeedback();
  const visible = useEditorVisible();
  const items = snapshot?.project.items;
  const media = useMemo(() => items ? { items } : null, [items]);
  const timelineSession = useTimelineViewStates(snapshot, projectGeneration);
  const cutTool = useTimelineCutTool({ comp: comp ?? null, busy: timelineBusy ?? busy, execute, time: snapshot?.project.time ?? 0, view: timelineView });
  const addon = currentAddon(comp ?? null, selectedLayer);
  const layoutProfiles = useLayoutProfiles(true);
  return <>
    {layoutSlot && createPortal(<LayoutProfilesPopover controller={layoutProfiles} />, layoutSlot)}
    <m.div {...reveal} key={`workspace:${projectGeneration}`} initial={false} className="editor-workspace editor-layout-host">
    <EditorLayout groups={layoutProfiles.groups}
      library={
        <LibraryPanel
          tab={libraryTab}
          onTabChange={setLibraryTab}
          mediaCount={snapshot?.project.items.length ?? 0}
          media={<ProjectWorkspace generation={projectGeneration} revision={previewRevision} project={media} unavailable={Boolean(error) && !snapshot} active={active} busy={busy} execute={execute} onCreate={create} />}
          effects={<EffectsPanel active={visible && libraryTab === "effects"} context={propertyContext} stage={libraryStage} timeline={snapshot?.comp ? { execute, busy, frameRate: snapshot.comp.frameRate, selectedCount: snapshot.project.selectedLayers.length } : undefined} onPreview={playFrom} onShowProperties={showAddedProperties} />}
          addons={<LazyAddonsPanel active={visible && libraryTab === "addons"} onOpen={addonDialog.open} />}
          scene3d={<LazyScene3dPanel comp={comp ?? null} selectedLayers={snapshot?.project.selectedLayers ?? []} busy={busy} execute={execute} />}
        />
      }
      viewer={
        <section className="composition-panel studio-panel" aria-label="Kompositionsvorschau">
          <CompositionViewer
            generation={projectGeneration}
            revision={previewRevision}
            comp={comp ?? null}
            pin={snapshot?.viewerPin}
            frame={frame}
            busy={busy}
            playback={surface}
            onCreate={create}
            onDemo={demo}
            layers={scrub?.active ? [] : snapshot?.viewer ?? []}
            selectedLayers={snapshot?.project.selectedLayers ?? []}
            time={snapshot?.project.time ?? 0}
            execute={execute}
            cutTool={cutTool}
            layerTree={snapshot?.layer?.properties}
          />
          <PreviewControls
            pinnedAway={pinnedAway}
            recording={<RecordingPopover key={`recording:${projectGeneration}`} open={recordingOpen} onOpenChange={setRecordingOpen} comp={comp?.id ?? null} time={snapshot?.project.time ?? 0} busy={busy} playing={playing} preparing={surface.preparing} clock={clock} execute={execute} onPlayback={togglePlayback} />}
            comp={comp ?? null}
            time={snapshot?.project.time ?? 0}
            clock={previewClock ?? clock}
            busy={busy}
            playing={playing}
            execute={execute}
            onPlayback={togglePlayback}
          />
        </section>
      }
      inspector={
        <Inspector
          tree={filterProperties(snapshot?.layer?.properties ?? null, propertyFilter)}
          context={propertyContext}
          name={selectedLayer?.name}
          expanded={Boolean(propertyFilter)}
          revealPath={propertyFilter.startsWith("path:") ? propertyFilter : undefined}
          reveal={propertyReveal}
          composition={<CompositionSettingsPanel comp={comp ?? null} generation={projectGeneration} revision={previewRevision} busy={busy} execute={execute} />}
          color={<ColorPanel comp={comp ?? null} project={snapshot?.project ?? null} active={visible && inspectorTab === "color"} playing={playing} revision={previewRevision} execute={execute} onCompare={() => openTool("color.compare")} />}
          source={addon && <AddonSource addon={addon.addon} busy={busy && !playing} onEdit={() => addonDialog.open(addon.target)} />}
          tab={inspectorTab}
          onTabChange={setInspectorTab}
        />
      }
      timeline={
        <TimelineViewContext value={timelineSession.states}>
          <TimelineWorkspace
            view={timelineView}
            onViewChange={setTimelineView}
            commands={commands}
            onCommand={runCommand}
            cutTool={cutTool}
            propertyTree={snapshot?.layer?.properties}
            propertyFilter={propertyFilter}
            onClearFilter={clearPropertyFilter}
            onTemplates={addonDialog.browse}
            revision={previewRevision}
            key={`${timelineSession.generation}:${comp?.id ?? "empty"}`}
            comp={comp ?? null}
            time={snapshot?.project.time ?? 0}
            selectedLayers={snapshot?.project.selectedLayers ?? []}
            selectedKeys={snapshot?.project.selectedKeys}
            busy={timelineBusy ?? busy}
            scrub={scrub}
            execute={execute}
            clock={clock}
            cache={cache}
          />
        </TimelineViewContext>
      }
    />
  </m.div>
  </>;
}
