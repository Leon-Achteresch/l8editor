import { ExportDialog } from "./export/ExportDialog";
import { useEditorWorkspace } from "./hooks/use-editor-workspace";

import { Play, Square } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { CommandPalette } from "@/components/motion/command-palette";

import { PlaybackTime } from "./playback/PlaybackTime";

import { filterProperties } from "./lib/filter-properties";
import { ShortcutDialog } from "./shortcut-dialog";

import { AnimatePresence, m } from "motion/react";
import { AlertCircle, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";

import { Inspector } from "./inspector";
import { TimelineWorkspace } from "./timeline/TimelineWorkspace";
import { EditorToolbar } from "./editor-toolbar";
import { ProjectWorkspace } from "./project/ProjectWorkspace";
import { PreviewPanel } from "./PreviewPanel";
import { EditorToolsPlaceholder } from "./EditorToolsPlaceholder";

import { CompositionViewer } from "./composition-viewer";
import { EditorStatus } from "./editor-status";

import "./editor.css";
import "./effectcraft.css";

export function Editor() {
  const { reveal } = useMotionFeedback();
  const {
    execute,
    snapshot,
    commands,
    bindings,
    frame,
    error,
    previewRevision,
    request,
    setRequest,
    shortcutListOpen,
    setShortcutListOpen,
    propertyFilter,
    inspectorTab,
    setInspectorTab,
    timelineView,
    setTimelineView,
    playing,
    playbackError,
    togglePlayback,
    surface,
    clock,
    busy,
    runShortcut,
    comp,
    active,
    openExport,
    exportOpen,
    setExportOpen,
    selectedLayer,
    propertyContext,
    action,
    create,
    demo,
  } = useEditorWorkspace();
  return (
    <div className="editor effectcraft-editor" aria-busy={busy}>
      <EditorToolbar
        name={snapshot?.project.path?.split(/[\\/]/).pop() || "Unbenanntes Projekt"}
        busy={busy}
        active={active}
        canUndo={commands.some((command) => command.id === "edit.undo" && command.enabled)}
        canRedo={commands.some((command) => command.id === "edit.redo" && command.enabled)}
        onShortcuts={() => setShortcutListOpen(true)}
        onCreate={create}
        onDemo={demo}
        onUndo={() => action("edit.undo")}
        onRedo={() => action("edit.redo")}
        onExport={openExport}
      />
      {comp && <ExportDialog key={comp.id} open={exportOpen} onOpenChange={setExportOpen}
        engineError={error} project={snapshot?.project ?? null} comp={comp} busy={busy} execute={execute} />}
      {!active && <EditorToolsPlaceholder />}
      <CommandPalette
        shortcut="?"
        open={shortcutListOpen}
        onOpenChange={setShortcutListOpen}
        placeholder="Tastaturbefehle suchen ..."
        items={bindings.map((binding) => ({
          id: binding.key,
          label: binding.label,
          hint: binding.keys.join(" / "),
          group: binding.scope,
          keywords: [binding.command, ...binding.keys],
          onSelect: () => runShortcut(binding),
        }))}
      />
      {request && (
        <ShortcutDialog
          key={request.key}
          binding={request}
          busy={busy}
          execute={execute}
          onClose={() => setRequest(null)}
        />
      )}
      {playbackError && (
        <p role="alert" className="editor-error">
          {playbackError}
        </p>
      )}
      <AnimatePresence initial={false}>
        {error && (
          <m.div {...reveal} key="engine-error" role="alert" className="editor-error">
            <AlertCircle size={16} aria-hidden="true" />
            <span>{error}</span>
          </m.div>
        )}
      </AnimatePresence>
      <div className="editor-workspace">
        <ProjectWorkspace
          project={snapshot?.project ?? null}
          active={active}
          busy={busy}
          execute={execute}
        />
        <section className="composition-panel">
          <CompositionViewer
            comp={comp ?? null}
            frame={frame}
            busy={busy}
            playback={surface}
            onCreate={create}
            onDemo={demo}
            layers={snapshot?.viewer ?? []}
            selectedLayers={snapshot?.project.selectedLayers ?? []}
            time={snapshot?.project.time ?? 0}
            execute={execute}
          />
          <div className="transport">
            <span className="transport-label">Frame</span>
            <IconButton
              icon={playing ? <Square size={13} /> : <Play size={13} />}
              title={playing ? "Vorschau stoppen" : "Vorschau starten"}
              tooltip="Leertaste: Wiedergabe starten / stoppen"
              disabled={!active || (busy && !playing)}
              onClick={() => togglePlayback()}
            />
            <Button
              size="sm"
              variant="ghost"
              disabled={busy || !active}
              onClick={() => action("time.previousFrame")}
            >
              <ChevronLeft size={13} aria-hidden="true" />
              Zurück
            </Button>
            <PlaybackTime time={snapshot?.project.time ?? 0} clock={clock} />
            <Button
              size="sm"
              variant="ghost"
              disabled={busy || !active}
              onClick={() => action("time.nextFrame")}
            >
              Weiter
              <ChevronRight size={13} aria-hidden="true" />
            </Button>
            <span className="preview-quality">RAM-Vorschau</span>
          </div>
        </section>
        <aside className="editor-inspector-column">
          <PreviewPanel
            comp={comp ?? null}
            time={snapshot?.project.time ?? 0}
            busy={busy}
            playing={playing}
            surface={surface}
            execute={execute}
            onPlayback={togglePlayback}
          />
          <Inspector
            tree={filterProperties(snapshot?.layer?.properties ?? null, propertyFilter)}
            context={propertyContext}
            name={selectedLayer?.name}
            expanded={Boolean(propertyFilter)}
            tab={inspectorTab}
            onTabChange={setInspectorTab}
          />
        </aside>
        <TimelineWorkspace
          view={timelineView}
          onViewChange={setTimelineView}
          propertyTree={snapshot?.layer?.properties}
          propertyFilter={propertyFilter}
          revision={previewRevision}
          key={comp?.id ?? "empty"}
          comp={comp ?? null}
          time={snapshot?.project.time ?? 0}
          selectedLayers={snapshot?.project.selectedLayers ?? []}
          busy={busy}
          execute={execute}
          clock={clock}
        />
      </div>
      <EditorStatus
        connected={Boolean(snapshot)}
        busy={busy}
        dirty={snapshot?.project.dirty ?? false}
        frameRate={comp?.frameRate}
      />
    </div>
  );
}
