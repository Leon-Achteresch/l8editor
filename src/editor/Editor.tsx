import { Suspense, useEffect, useEffectEvent, useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import { CollabHost } from "@/features/collab/CollabHost";
import { GuideHost } from "@/features/guide/GuideHost";
import { openFirstSteps } from "@/features/guide/lib/first-steps";
import { LazyGlossaryNote } from "@/components/glossary/LazyGlossaryNote";
import { useAfterStart } from "@/hooks/use-after-start";
import { useDensity } from "@/hooks/use-density";
import { useWorkspaceView } from "@/features/studio/shell/hooks/use-workspace-view";
import { LazyStudioPanels } from "@/features/studio/shell/LazyStudioPanels";
import { HistoryPopover } from "./history/HistoryPopover";
import { useBusyAttribute } from "./hooks/use-busy-attribute";
import { useEditorWorkspace } from "./hooks/use-editor-workspace";
import { useEditorVisible } from "./hooks/use-editor-visible";
import { FontBatchProvider } from "./inspector/font-family/batch/FontBatchProvider";
import { EditorActivityContext } from "./lib/editor-activity-context";
import { EditorVisibilityContext } from "./lib/editor-visibility-context";
import { repeatedInputGuard } from "./lib/repeated-input";
import { needsDialogs } from "./lib/needs-dialogs";
import { ProjectThumbnailProvider } from "./project/ProjectThumbnailProvider";
import { EditorSession } from "./session/EditorSession";
import { OlderBackupNotice } from "./session/OlderBackupNotice";
import { EditorErrorNotice } from "./shell/EditorErrorNotice";
import { useErrorHint } from "./hooks/use-error-hint";
import { EditorToolbar } from "./shell/EditorToolbar";
import { LazyEditorDialogs } from "./shell/LazyEditorDialogs";
import { LazyEditorPanels } from "./shell/LazyEditorPanels";
import { LegalNotices } from "./shell/LegalNotices";
import { useTimelineViewStates } from "./timeline/hooks/use-timeline-view-states";
import { CompositionWelcome } from "./welcome/CompositionWelcome";
import "./workspace.css";

export function Editor() {
  const density = useDensity();
  const workspace = useEditorWorkspace();
  const {
    execute, running, snapshot, commands, error, busy, active, playing, playbackError, previewRevision, projectGeneration,
    overviewOpen, openOverview, exportOpen, openExport, historyOpen, setHistoryOpen, action, create, demo, newProject,
  } = workspace;
  const studio = useWorkspaceView() === "studio";
  const visible = useEditorVisible();
  const timelineSession = useTimelineViewStates(snapshot, projectGeneration);
  const stopPlayback = useEffectEvent(() => { if (playing) workspace.togglePlayback("stop"); });
  useEffect(() => { stopPlayback(); }, [studio]);
  const visibleError = exportOpen || overviewOpen ? null : error;
  const hinted = useErrorHint(visibleError);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const stillShown = dismissed.filter((message) => message === error || message === playbackError);
  if (stillShown.length < dismissed.length) setDismissed(stillShown);
  const dismiss = (message: string) => studio ? () => setDismissed((known) => [...known, message]) : undefined;
  const root = useRef<HTMLDivElement>(null);
  useBusyAttribute(root, running, busy);
  const [inputGuard] = useState(() => repeatedInputGuard(running.get));
  const [layoutSlot, setLayoutSlot] = useState<HTMLElement | null>(null);
  const hasProject = Boolean(snapshot?.project.path || snapshot?.project.items.length || snapshot?.project.dirty);
  const started = useAfterStart(snapshot !== null && !busy);
  const dialogsWanted = useAfterStart(started, needsDialogs(workspace));
  useEffect(() => {
    if (!started) return;
    void LazyEditorPanels.preload();
    void LazyGlossaryNote.preload();
  }, [started]);
  return (
    <EditorActivityContext value={running}><FontBatchProvider generation={projectGeneration}><ProjectThumbnailProvider generation={projectGeneration} revision={previewRevision}>
    <div ref={root} className="editor studio-editor" data-density={density} {...inputGuard}>
      <EditorSession snapshot={snapshot} busy={busy} execute={execute} onOverview={openOverview} />
      <EditorToolbar
        history={<HistoryPopover open={historyOpen} onOpenChange={setHistoryOpen} revision={previewRevision} busy={busy} execute={execute}
          disabled={busy || !commands.some((command) => (command.id === "edit.undo" || command.id === "edit.redo") && command.enabled)} />}
        layoutProfiles={!studio && (active || hasProject) ? <span ref={setLayoutSlot} className="contents" /> : undefined}
        onProjects={() => openOverview()}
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
        exportOpen={exportOpen}
        execute={execute}
      />
      <div className="editor-errors"><AnimatePresence initial={false}>
        {playbackError && !dismissed.includes(playbackError) && <EditorErrorNotice key="playback-error" error={playbackError} onDismiss={dismiss(playbackError)} />}
        {visibleError && !hinted && !dismissed.includes(visibleError) && <EditorErrorNotice key="engine-error" error={visibleError} onDismiss={dismiss(visibleError)} />}
      </AnimatePresence></div>
      {dialogsWanted && <Suspense fallback={null}><LazyEditorDialogs workspace={workspace} /></Suspense>}
      <OlderBackupNotice project={snapshot?.project} execute={execute} />
      <CollabHost snapshot={snapshot} clock={workspace.clock} execute={execute} />
      {studio ? <Suspense fallback={<p role="status" className="sr-only">KI-Studio wird geladen …</p>}><LazyStudioPanels workspace={workspace} timelineSession={timelineSession} /></Suspense>
        : !active && !hasProject ? <CompositionWelcome key="welcome" busy={busy} hasProject={hasProject} onCreate={create} onNewProject={newProject} onBrowse={() => openOverview()} onDemo={demo} onFirstSteps={openFirstSteps} onAddons={workspace.addonDialog.browse} /> : <Suspense fallback={<p role="status" className="sr-only">Arbeitsfläche wird geladen …</p>}><LazyEditorPanels workspace={workspace} timelineSession={timelineSession} layoutSlot={layoutSlot} /></Suspense>}
      <EditorVisibilityContext value={visible && !studio}><GuideHost snapshot={snapshot} playing={playing} execute={execute} /></EditorVisibilityContext>
      <LegalNotices />
    </div>
    </ProjectThumbnailProvider></FontBatchProvider></EditorActivityContext>
  );
}
