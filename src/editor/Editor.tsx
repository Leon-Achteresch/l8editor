import { useDensity } from "@/hooks/use-density";
import { FontBatchProvider } from "./inspector/font-family/batch/FontBatchProvider";
import { CompositionCreateDialog } from "./composition/CompositionCreateDialog";
import { LottieExportNotice } from "./export/LottieExportNotice";
import { ProjectExportDialog } from "./export/ProjectExportDialog";
import { VariantsDialog } from "./variants/VariantsDialog";
import { KeyframeAssistDialog } from "./keyframes/assist/KeyframeAssistDialog";
import { AudioKeyframesDialog } from "./animation/audio/AudioKeyframesDialog";
import { TimelineInterchangeDialog } from "./interchange/TimelineInterchangeDialog";
import { useEditorWorkspace } from "./hooks/use-editor-workspace";
import { useEditorVisible } from "./hooks/use-editor-visible";
import { useBusyAttribute } from "./hooks/use-busy-attribute";
import { EditorActivityContext } from "./lib/editor-activity-context";
import { repeatedInputGuard } from "./lib/repeated-input";
import { Suspense, useMemo, useRef, useState } from "react";

import { filterProperties } from "./inspector/lib/filter-properties";
import { ShortcutDialog } from "./shortcuts/ShortcutDialog";

import { AnimatePresence, m } from "motion/react";
import { ProjectOpenNotice } from "./project/ProjectOpenNotice";
import { AcceptHandoverDialog } from "./handover/AcceptHandoverDialog";
import { HandoverDialog } from "./handover/HandoverDialog";
import { HandoverNotice } from "./handover/HandoverNotice";
import { EditorErrorNotice } from "./shell/EditorErrorNotice";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";

import { Inspector } from "./inspector/Inspector";
import { ProjectThumbnailProvider } from "./project/ProjectThumbnailProvider";
import { EditorLayout } from "./layout/EditorLayout";
import { ExpressionSearchPalette } from "./expression-search/ExpressionSearchPalette";
import { LayoutProfilesPopover } from "./layout/LayoutProfilesPopover";
import { HistoryPopover } from "./history/HistoryPopover";
import { LazyEditorToolDialog } from "./tools/LazyEditorToolDialog";
import { ColorPanel } from "./color/ColorPanel";
import { RecordingPopover } from "./recording/RecordingPopover";
import { useLayoutProfiles } from "./layout/hooks/use-layout-profiles";
import { TimelineWorkspace } from "./timeline/TimelineWorkspace";
import { TimelineViewContext } from "./timeline/lib/timeline-view-context";
import { useTimelineViewStates } from "./timeline/hooks/use-timeline-view-states";
import { useTimelineCutTool } from "./timeline/hooks/use-timeline-cut-tool";
import { EditorToolbar } from "./shell/EditorToolbar";
import { EditorSession } from "./session/EditorSession";
import { ProjectWorkspace } from "./project/ProjectWorkspace";
import { ProjectOverview } from "./overview/ProjectOverview";
import { PreviewControls } from "./viewer/PreviewControls";
import { CompositionSettingsPanel } from "./composition/CompositionSettingsPanel";
import { CompositionWelcome } from "./welcome/CompositionWelcome";

import { GuideHost } from "@/features/guide/GuideHost";
import { openFirstSteps } from "@/features/guide/lib/first-steps";
import { CompositionViewer } from "./viewer/CompositionViewer";
import { LegalNotices } from "./shell/LegalNotices";
import { LibraryPanel } from "./library/LibraryPanel";
import { EffectsPanel } from "./effects/EffectsPanel";
import { LazyAddonDialog } from "./addons/LazyAddonDialog";
import { AddonPickerDialog } from "./addons/AddonPickerDialog";
import { AddonSource } from "./addons/AddonSource";
import { LazyAddonsPanel } from "./addons/LazyAddonsPanel";
import { useAddonDialog } from "./addons/hooks/use-addon-dialog";
import { currentAddon } from "./addons/lib/current-addon";
import { LazyScene3dPanel } from "./scene3d/LazyScene3dPanel";

import "./workspace.css";

export function Editor() {
  const density = useDensity();
  const { reveal } = useMotionFeedback();
  const visible = useEditorVisible();
  const {
    execute,
    running,
    overviewOpen,
    setOverviewOpen,
    snapshot,
    commands,
    frame,
    error,
    previewRevision,
    projectGeneration,
    projectOpenReport,
    lottieExportReport,
    incomingHandover,
    closeIncomingHandover,
    handover,
    setHandoverOpen,
    scrub,
    pinnedAway,
    timelineBusy,
    request,
    setRequest,
    propertyFilter,
    clearPropertyFilter,
    expressionSearchOpen, setExpressionSearchOpen, revealExpression,
    inspectorTab,
    setInspectorTab,
    libraryTab,
    setLibraryTab,
    timelineView,
    setTimelineView,
    playing,
    playbackError,
    togglePlayback,
    surface,
    clock,
    cache,
    previewClock,
    busy,
    runCommand,
    comp,
    active,
    openExport,
    exportOpen,
    setExportOpen,
    variantsOpen,
    setVariantsOpen,
    interchange,
    setInterchangeOpen,
    audioKeys,
    setAudioKeysOpen,
    keyAssist,
    setKeyAssistOpen,
    historyOpen,
    setHistoryOpen,
    recordingOpen,
    setRecordingOpen,
    tool,
    openTool,
    closeTool,
    selectedLayer,
    propertyContext,
    libraryStage,
    playFrom,
    action,
    create,
    demo,
    newProject,
  } = useEditorWorkspace();
  const root = useRef<HTMLDivElement>(null);
  useBusyAttribute(root, running, busy);
  const [inputGuard] = useState(() => repeatedInputGuard(running.get));
  const items = snapshot?.project.items;
  const media = useMemo(() => items ? { items } : null, [items]);
  const timelineSession = useTimelineViewStates(snapshot, projectGeneration);
  const cutTool = useTimelineCutTool({ comp: comp ?? null, busy: timelineBusy ?? busy, execute, time: snapshot?.project.time ?? 0, view: timelineView });
  const hasProject = Boolean(snapshot?.project.path || snapshot?.project.items.length || snapshot?.project.dirty);
  const addonDialog = useAddonDialog(() => { if (playing) togglePlayback("stop"); });
  const addon = currentAddon(comp ?? null, selectedLayer);
  const layoutProfiles = useLayoutProfiles(active || hasProject);
  return (
    <EditorActivityContext value={running}><FontBatchProvider generation={projectGeneration}><ProjectThumbnailProvider generation={projectGeneration} revision={previewRevision}>
    <div ref={root} className="editor studio-editor" data-density={density} {...inputGuard}>
      <EditorSession snapshot={snapshot} busy={busy} execute={execute} onOverview={() => setOverviewOpen(true)} />
      <ProjectOverview open={overviewOpen} onOpenChange={setOverviewOpen} snapshot={snapshot} busy={busy} engineError={error} execute={execute} onCreate={create} onRequest={setRequest} />
      <EditorToolbar
        history={<HistoryPopover open={historyOpen} onOpenChange={setHistoryOpen} revision={previewRevision} busy={busy} execute={execute}
          disabled={busy || !commands.some((command) => (command.id === "edit.undo" || command.id === "edit.redo") && command.enabled)} />}
        layoutProfiles={(active || hasProject) ? <LayoutProfilesPopover controller={layoutProfiles} /> : undefined}
        onProjects={() => setOverviewOpen(true)}
        name={snapshot?.project.path?.split(/[\\/]/).pop() || "Unbenanntes Projekt"}
        busy={busy}
        connected={Boolean(snapshot)}
        active={active}
        dirty={snapshot?.project.dirty}
        canUndo={commands.some((command) => command.id === "edit.undo" && command.enabled)}
        canRedo={commands.some((command) => command.id === "edit.redo" && command.enabled)}
        onUndo={() => action("edit.undo")}
        onRedo={() => action("edit.redo")}
        onExport={openExport}
        execute={execute}
      />
      <ExpressionSearchPalette key={`expressions:${projectGeneration}:${snapshot?.project.path ?? ""}`} open={expressionSearchOpen} onOpenChange={setExpressionSearchOpen}
        projectGeneration={projectGeneration} projectPath={snapshot?.project.path ?? null} revision={previewRevision} busy={busy} execute={execute} onReveal={revealExpression} />
      <ProjectExportDialog key={projectGeneration} open={exportOpen} onOpenChange={setExportOpen}
        engineError={error} project={snapshot?.project ?? null} comp={comp ?? null} busy={busy} execute={execute} />
      <VariantsDialog key={`variants:${projectGeneration}`} open={variantsOpen} onOpenChange={setVariantsOpen} project={snapshot?.project ?? null} comp={comp ?? null} />
      <TimelineInterchangeDialog key={`interchange:${projectGeneration}:${interchange.run}`} mode={interchange.mode} open={interchange.open} onOpenChange={setInterchangeOpen}
        comp={comp ?? null} execute={execute} />
      <AudioKeyframesDialog key={`audio-keys:${projectGeneration}:${audioKeys.run}`} open={audioKeys.open} onOpenChange={setAudioKeysOpen}
        comp={comp ?? null} selectedLayers={snapshot?.project.selectedLayers ?? []} execute={execute} />
      <KeyframeAssistDialog key={`key-assist:${projectGeneration}:${keyAssist.run}`} mode={keyAssist.mode} open={keyAssist.open} onOpenChange={setKeyAssistOpen}
        selectedKeyCount={snapshot?.project.selectedKeys?.length ?? 0} execute={execute} />
      <HandoverDialog key={`handover:${handover.run}`} open={handover.open} onOpenChange={setHandoverOpen} />
      {incomingHandover && <AcceptHandoverDialog key={incomingHandover} path={incomingHandover} execute={execute} onClose={closeIncomingHandover} />}
      {tool && <Suspense fallback={null}><LazyEditorToolDialog key={`tool:${projectGeneration}`} tool={tool} comp={comp ?? null} project={snapshot?.project ?? null} busy={busy} execute={execute} onClose={closeTool} /></Suspense>}
      <AnimatePresence>
        {request?.command === "comp.new" && <CompositionCreateDialog key="comp-new" busy={busy} execute={execute} onClose={() => setRequest(null)} />}
      </AnimatePresence>
      {request && request.command !== "comp.new" && (
        <ShortcutDialog
          key={request.key}
          binding={request}
          engineError={error}
          busy={busy}
          execute={execute}
          onClose={() => setRequest(null)}
        />
      )}
      <AnimatePresence initial={false}>
        {playbackError && <EditorErrorNotice key="playback-error" error={playbackError} />}
        {error && !exportOpen && !overviewOpen && (
          <EditorErrorNotice key="engine-error" error={error} />
        )}
      </AnimatePresence>
      {lottieExportReport && <LottieExportNotice key={`lottie:${projectGeneration}:${lottieExportReport.actionId}`} result={lottieExportReport.result} />}
      {projectOpenReport && <ProjectOpenNotice key={`open:${projectGeneration}`} report={projectOpenReport} generation={projectGeneration} execute={execute} />}
      {projectOpenReport && <HandoverNotice key={`handed:${projectGeneration}`} path={projectOpenReport.path} />}
      {!active && !hasProject ? <CompositionWelcome key="welcome" busy={busy} hasProject={hasProject} onCreate={create} onNewProject={newProject} onBrowse={() => setOverviewOpen(true)} onDemo={demo} onFirstSteps={openFirstSteps} onAddons={addonDialog.browse} /> : <m.div {...reveal} key={`workspace:${projectGeneration}`} initial={false} className="editor-workspace editor-layout-host">
        <EditorLayout groups={layoutProfiles.groups}
          library={
            <LibraryPanel
              tab={libraryTab}
              onTabChange={setLibraryTab}
              mediaCount={snapshot?.project.items.length ?? 0}
              media={<ProjectWorkspace generation={projectGeneration} revision={previewRevision} project={media} unavailable={Boolean(error) && !snapshot} active={active} busy={busy} execute={execute} onCreate={create} />}
              effects={<EffectsPanel active={visible && libraryTab === "effects"} context={propertyContext} stage={libraryStage} timeline={snapshot?.comp ? { execute, busy, frameRate: snapshot.comp.frameRate, selectedCount: snapshot.project.selectedLayers.length } : undefined} onPreview={playFrom} onShowProperties={() => setInspectorTab("properties")} />}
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
      </m.div>}
      <GuideHost snapshot={snapshot} playing={playing} execute={execute} />
      <AddonPickerDialog open={addonDialog.browsing} onOpenChange={addonDialog.setBrowsing} onOpen={addonDialog.open} />
      {addonDialog.target && <LazyAddonDialog key={projectGeneration} target={addonDialog.target} start={{ comp: active ? snapshot?.comp?.id ?? null : null }} items={snapshot?.project.items ?? []} busy={busy} engineError={error} execute={execute} onClose={addonDialog.close} />}
      <LegalNotices />
    </div>
    </ProjectThumbnailProvider></FontBatchProvider></EditorActivityContext>
  );
}
