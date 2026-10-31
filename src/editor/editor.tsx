import { useProjectMenu } from "./hooks/use-project-menu";
import { useCallback, useState } from "react";
import { Play, Square } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { CommandPalette } from "@/components/motion/command-palette";
import { useEditorShortcuts } from "./hooks/use-editor-shortcuts";
import { usePlayback } from "./hooks/use-playback";
import { PlaybackTime } from "./playback/PlaybackTime";
import { activateViewerShortcut } from "./lib/viewer-shortcut-actions";
import { filterProperties } from "./lib/filter-properties";
import { ShortcutDialog } from "./shortcut-dialog";
import type { ShortcutBinding } from "./types/shortcuts";
import type { InspectorTab } from "./types/inspector";
import { AnimatePresence, m } from "motion/react";
import { AlertCircle, ChevronLeft, ChevronRight } from "lucide-react";
import { MotionButton } from "@/components/interaction/MotionButton";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { focusWorkspaceSection } from "@/features/shell/lib/workspace-navigation";
import { Inspector } from "./inspector";
import { TimelineWorkspace } from "./timeline/TimelineWorkspace";
import { EditorToolbar } from "./editor-toolbar";
import { EditorMenubar } from "./EditorMenubar";
import { ProjectWorkspace } from "./project/ProjectWorkspace";
import { PreviewPanel } from "./PreviewPanel";
import { EditorToolsPlaceholder } from "./EditorToolsPlaceholder";
import type { TimelineView } from "./timeline/types/workspace";
import { CompositionViewer } from "./composition-viewer";
import { EditorStatus } from "./editor-status";
import { useEditor } from "./hooks/use-editor";
import "./editor.css";
import "./effectcraft.css";

export function Editor() {
  const { reveal } = useMotionFeedback();
  const { snapshot, commands, bindings, frame, busy: engineBusy, error, result, execute, previewRevision } = useEditor();
  const [request, setRequest] = useState<ShortcutBinding | null>(null);
  const [shortcutListOpen, setShortcutListOpen] = useState(false);
  const [propertyFilter, setPropertyFilter] = useState("");
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("properties");
  const [timelineView, setTimelineView] = useState<TimelineView>("layers");
  const { playing, playbackError, togglePlayback, surface, clock } = usePlayback({ snapshot, busy: engineBusy, execute, previewRevision });
  const busy = engineBusy || playing;
  const requestShortcut = (binding: ShortcutBinding) => {
    if (activateViewerShortcut(binding.command)) return;
    if (["app.keyboardShortcuts", "app.commandPalette"].includes(binding.command)) setShortcutListOpen(true);
    else if (binding.command === "app.find") focusWorkspaceSection(".project-panel input");
    else setRequest(binding);
  };
  const runShortcut = useEditorShortcuts({ snapshot, commands, bindings, busy, execute, onPlayback: togglePlayback, onRequest: requestShortcut, onReveal: (filter) => { setPropertyFilter((current) => current === filter ? "" : filter); setInspectorTab("properties"); setTimelineView("layers"); focusWorkspaceSection(".timeline-workspace"); } });
  const comp = snapshot?.comp;
  const active = Boolean(comp);
  const openShortcuts = useCallback(() => setShortcutListOpen(true), []);
  const openExport = useCallback(() => setTimelineView("render"), []);
  useProjectMenu({ busy, active, path: snapshot?.project.path, execute, onRequest: setRequest, onShortcuts: openShortcuts, onExport: openExport });
  const selectedLayer = comp?.layers.find((layer) => layer.id === snapshot?.project.selectedLayers[0]);
  const propertyContext = comp && selectedLayer && snapshot ? {
    comp: comp.id, layer: selectedLayer.id, time: snapshot.project.time, frameRate: comp.frameRate,
    duration: comp.duration, start: selectedLayer.start, stretch: selectedLayer.stretch, busy, execute,
  } : null;
  const action = (id: string, params: Record<string, unknown> = {}) => { void execute(id, params); };
  const create = () => action("comp.new", { name: "Composition", width: 1280, height: 720, frameRate: 30, duration: 5 });
  const demo = () => action("file.openDemoProject");
  return <div className="editor effectcraft-editor" aria-busy={busy}>
    <EditorToolbar name={snapshot?.project.path?.split(/[\\/]/).pop() || "Unbenanntes Projekt"} busy={busy} active={active}
      canUndo={commands.some((command) => command.id === "edit.undo" && command.enabled)} canRedo={commands.some((command) => command.id === "edit.redo" && command.enabled)}
      onShortcuts={() => setShortcutListOpen(true)} onCreate={create} onDemo={demo} onUndo={() => action("edit.undo")} onRedo={() => action("edit.redo")} onExport={openExport} />
    <EditorMenubar commands={commands} busy={busy} onShortcuts={openShortcuts} onCommand={(command) => {
      if (command.id === "file.openDemoProject") { demo(); return; }
      if (command.id === "file.newProject" || command.id === "comp.close") { action(command.id); return; }
      if (command.id === "renderQueue.add") { openExport(); action(command.id); return; }
      const binding = bindings.find((item) => item.command === command.id);
      if (binding) { runShortcut(binding); return; }
      if (command.id === "comp.new") { create(); return; }
      if (/^(edit\.|keys\.|layer\.new|effect\.)/.test(command.id)) { action(command.id); return; }
      requestShortcut({ key: command.id, command: command.id, label: command.label, keys: [], scope: "Editor" });
    }} />
    {!active && <EditorToolsPlaceholder />}
    <CommandPalette shortcut="?" open={shortcutListOpen} onOpenChange={setShortcutListOpen} placeholder="Tastaturbefehle suchen ..." items={bindings.map((binding) => ({ id: binding.key, label: binding.label, hint: binding.keys.join(" / "), group: binding.scope, keywords: [binding.command, ...binding.keys], onSelect: () => runShortcut(binding) }))} />
    {request && <ShortcutDialog key={request.key} binding={request} busy={busy} execute={execute} onClose={() => setRequest(null)} />}
    {playbackError && <p role="alert" className="editor-error">{playbackError}</p>}
    <AnimatePresence initial={false}>{error && <m.div {...reveal} key="engine-error" role="alert" className="editor-error"><AlertCircle size={16} aria-hidden="true" /><span>{error}</span></m.div>}</AnimatePresence>
    <div className="editor-workspace">
      <ProjectWorkspace project={snapshot?.project ?? null} active={active} busy={busy} execute={execute} />
      <section className="composition-panel">
        <CompositionViewer comp={comp ?? null} frame={frame} busy={busy} playback={surface} onCreate={create} onDemo={demo}
          layers={snapshot?.viewer ?? []} selectedLayers={snapshot?.project.selectedLayers ?? []} time={snapshot?.project.time ?? 0} execute={execute} />
        <div className="transport"><span className="transport-label">Frame</span><IconButton icon={playing ? <Square size={13} /> : <Play size={13} />} title={playing ? "Vorschau stoppen" : "Vorschau starten"} tooltip="Leertaste: Wiedergabe starten / stoppen" disabled={!active || (busy && !playing)} onClick={() => togglePlayback()} /><MotionButton size="small" variant="ghost" disabled={busy || !active} onClick={() => action("time.previousFrame")}><ChevronLeft size={13} aria-hidden="true" />Zurück</MotionButton><PlaybackTime time={snapshot?.project.time ?? 0} clock={clock} /><MotionButton size="small" variant="ghost" disabled={busy || !active} onClick={() => action("time.nextFrame")}>Weiter<ChevronRight size={13} aria-hidden="true" /></MotionButton><span className="preview-quality">RAM-Vorschau</span></div>
      </section>
      <aside className="editor-inspector-column"><PreviewPanel comp={comp ?? null} time={snapshot?.project.time ?? 0} busy={busy} playing={playing} surface={surface} execute={execute} onPlayback={togglePlayback} />
        <Inspector tree={filterProperties(snapshot?.layer?.properties ?? null, propertyFilter)} context={propertyContext} name={selectedLayer?.name} expanded={Boolean(propertyFilter)} tab={inspectorTab} onTabChange={setInspectorTab} commands={commands} busy={busy} execute={execute} result={result} />
      </aside>
      <TimelineWorkspace view={timelineView} onViewChange={setTimelineView} propertyTree={snapshot?.layer?.properties} propertyFilter={propertyFilter} revision={previewRevision} key={comp?.id ?? "empty"} comp={comp ?? null} time={snapshot?.project.time ?? 0} selectedLayers={snapshot?.project.selectedLayers ?? []} busy={busy} execute={execute} clock={clock} />
    </div>
    <EditorStatus connected={Boolean(snapshot)} busy={busy} dirty={snapshot?.project.dirty ?? false} frameRate={comp?.frameRate} />
  </div>;
}
