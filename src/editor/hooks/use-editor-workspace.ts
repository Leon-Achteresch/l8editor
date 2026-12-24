import { focusCompositionSettings } from "../composition/lib/composition-settings-focus";
import { focusEffectLibrary } from "../effects/lib/library-focus-event";
import { focusProjectSearch } from "../project/lib/project-search-event";
import { startProject } from "../lib/start-project";
import { useProjectMenu } from "../hooks/use-project-menu";
import { useCallback, useEffect, useEffectEvent, useState } from "react";
import type { MouseEvent } from "react";
import type { EngineCommand } from "../types/editor";

import { useAddonDialog } from "../addons/hooks/use-addon-dialog";
import { useEditorShortcuts } from "../shortcuts/hooks/use-editor-shortcuts";
import { useScrubPreview } from "../playback/hooks/use-scrub-preview";
import { usePlayback } from "../playback/hooks/use-playback";
import { usePlayFrom } from "../playback/hooks/use-play-from";

import { activateTimelineTool } from "../timeline/lib/timeline-tool-event";
import { activateViewerShortcut } from "../viewer/lib/viewer-shortcut-actions";
import { VIEWER_SHORTCUT_COMMANDS } from "../viewer/lib/viewer-shortcut-event";

import type { ShortcutBinding } from "../shortcuts/types/shortcuts";
import type { InspectorTab } from "../inspector/types/inspector";
import type { LibraryTab } from "../library/types/library-panel";

import { focusWorkspaceSection } from "@/features/shell/lib/workspace-navigation";
import { groupAddedAfter, highestUid } from "../inspector/lib/reveal-group";
import type { PropertyReveal } from "../inspector/types/properties";

import type { TimelineView } from "../timeline/types/workspace";

import { useEditor } from "../hooks/use-editor";
import type { ExpressionFilterTarget, ExpressionHit } from "../expression-search/types/expression-search";
import { resolveExpressionFilter } from "../expression-search/lib/resolve-expression-filter";
import { useEditorVisible } from "./use-editor-visible";
import { toggleSnapping } from "../timeline/lib/toggle-snapping";
import { isTimelineInterchangeCommand } from "../interchange/lib/timeline-interchange-commands";
import { keyframeAssistMode } from "../keyframes/assist/lib/keyframe-assist";
import type { KeyframeAssistState } from "../keyframes/assist/types/keyframe-assist";
import { AUDIO_KEYFRAMES_COMMAND } from "../animation/audio/lib/audio-keyframes";
import { isFrameExportCommand } from "../export/frame/lib/frame-export";
import { useFrameExport } from "../export/frame/hooks/use-frame-export";
import { EDITOR_COMMAND_LABELS } from "../lib/editor-command-labels";
import type { TimelineInterchangeState } from "../interchange/types/timeline-interchange";
import { isEditorTool } from "../tools/lib/editor-tools";
import type { EditorToolState } from "../tools/types/editor-tool";

const HISTORY_COMMAND = "edit.history";
const COLOR_COMMAND = "color.adjust";

function openShortcuts() {
  window.location.hash = "/settings/shortcuts";
}

export function useEditorWorkspace() {
  const {
    snapshot,
    commands,
    bindings,
    frame,
    busy: engineBusy,
    running,
    error,
    execute,
    previewRevision,
    projectGeneration,
    projectOpenReport,
    lottieExportReport,
    incomingHandover,
    closeIncomingHandover,
  } = useEditor();
  const [request, setRequest] = useState<ShortcutBinding | null>(null);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [overviewNotice, setOverviewNotice] = useState<string | null>(null);
  const openOverview = useCallback((notice: string | null = null) => {
    setOverviewNotice(notice);
    setOverviewOpen(true);
  }, []);
  const [propertyFilter, setPropertyFilter] = useState("");
  const [expressionFilterTarget, setExpressionFilterTarget] = useState<ExpressionFilterTarget | null>(null);
  const [expressionSearchOpen, setExpressionSearchOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("properties");
  const [propertyReveal, setPropertyReveal] = useState<PropertyReveal | null>(null);
  const [libraryTab, setLibraryTab] = useState<LibraryTab>("media");
  const [timelineView, setTimelineView] = useState<TimelineView>("layers");
  const pinnedAway = Boolean(snapshot?.viewerPin && snapshot.viewerPin.comp !== snapshot.comp?.id);
  const { playing, playbackError, togglePlayback: toggleAnyPlayback, surface, clock, cache } = usePlayback({
    snapshot: pinnedAway ? null : snapshot,
    busy: engineBusy,
    execute,
    previewRevision,
  });
  const togglePlayback = (shortcut?: unknown) => { if (playing || shortcut === "stop" || !running.get()) toggleAnyPlayback(shortcut); };
  const visible = useEditorVisible();
  const stopHiddenPlayback = useEffectEvent(() => { if (playing) togglePlayback("stop"); });
  useEffect(() => { if (!visible) stopHiddenPlayback(); }, [visible]);
  const scrubSession = useScrubPreview({ comp: pinnedAway ? null : snapshot?.comp ?? null, revision: previewRevision, execute });
  const scrub = pinnedAway ? undefined : scrubSession;
  const exportFrame = useFrameExport({ comp: snapshot?.comp ?? null, time: snapshot?.project.time ?? 0, execute });
  const timelineBusy = engineBusy || playing;
  const busy = timelineBusy || Boolean(scrub?.active);
  const playFrom = usePlayFrom({ busy, playing, execute, onToggle: togglePlayback });
  const requestShortcut = (binding: ShortcutBinding) => {
    if (binding.command === "expr.search") { setExpressionSearchOpen(true); return; }
    if (binding.command === "variants.queue") { setVariantsOpen(true); return; }
    if (binding.command === AUDIO_KEYFRAMES_COMMAND) { openAudioKeys(); return; }
    if (openKeyAssist(binding.command)) return;
    if (openTool(binding.command)) return;
    if (isFrameExportCommand(binding.command)) { void exportFrame(); return; }
    if (isTimelineInterchangeCommand(binding.command)) { openInterchange(binding.command); return; }
    if (activateTimelineTool(binding.command)) return;
    if (activateViewerShortcut(binding.command) || VIEWER_SHORTCUT_COMMANDS.has(binding.command)) return;
    if (binding.command === "app.commandPalette")
      document.querySelector<HTMLButtonElement>(".app-header-search")?.click();
    else if (binding.command === "app.keyboardShortcuts") openShortcuts();
    else if (binding.command === "editor.toggleSnapping") toggleSnapping();
    else if (binding.command === "renderQueue.export") setExportOpen(true);
    else if (binding.command === "effect.apply" || binding.command === "anim.applyBuiltinPreset") {
      setLibraryTab("effects");
      focusEffectLibrary(binding.command === "effect.apply" ? "effect" : "preset");
    }
    else if (binding.command === "comp.settings") { setInspectorTab("composition"); focusCompositionSettings(); }
    else if (binding.command === "app.find") { setLibraryTab("media"); focusProjectSearch(); }
    else if (binding.command === "app.settings") window.location.hash = "/settings/general";
    else setRequest(binding);
  };
  const runShortcut = useEditorShortcuts({
    snapshot,
    commands,
    bindings,
    busy,
    playing,
    running,
    execute,
    onPlayback: togglePlayback,
    onRequest: requestShortcut,
    onReveal: (filter) => {
      setExpressionFilterTarget(null);
      setPropertyFilter((current) => (current === filter ? "" : filter));
      setInspectorTab("properties");
      setTimelineView("layers");
      focusWorkspaceSection(".timeline-workspace");
    },
  });
  const comp = snapshot?.comp;
  const active = Boolean(comp);
  const [exportOpen, setExportOpen] = useState(false);
  const openExport = useCallback(() => setExportOpen(true), []);
  const [variantsOpen, setVariantsOpen] = useState(false);
  const [handover, setHandover] = useState({ open: false, run: 0 });
  const openHandover = useCallback(() => setHandover((current) => ({ open: true, run: current.run + 1 })), []);
  const setHandoverOpen = (open: boolean) => setHandover((current) => ({ ...current, open }));
  const [interchange, setInterchange] = useState<TimelineInterchangeState>({ mode: "import", open: false, run: 0 });
  const openInterchange = (command: string) => setInterchange((current) => ({ mode: command === "file.exportTimeline" ? "export" : "import", open: true, run: current.run + 1 }));
  const [audioKeys, setAudioKeys] = useState({ open: false, run: 0 });
  const openAudioKeys = () => setAudioKeys((current) => ({ open: true, run: current.run + 1 }));
  const [historyOpen, setHistoryOpen] = useState(false);
  const [recordingOpen, setRecordingOpen] = useState(false);
  const openRecording = useCallback(() => setRecordingOpen(true), []);
  const [toolRun, setToolRun] = useState(0);
  const [tool, setTool] = useState<EditorToolState | null>(null);
  const openTool = (command: string) => {
    if (command === HISTORY_COMMAND) { setHistoryOpen(true); return true; }
    if (command === COLOR_COMMAND) { setInspectorTab("color"); focusWorkspaceSection(".inspector"); return true; }
    if (!isEditorTool(command)) return false;
    setToolRun(toolRun + 1);
    setTool({ command, run: toolRun + 1 });
    return true;
  };
  const closeTool = () => setTool(null);
  const [keyAssist, setKeyAssist] = useState<KeyframeAssistState>({ mode: "smooth", open: false, run: 0 });
  const openKeyAssist = (command: string) => {
    const mode = keyframeAssistMode(command);
    if (mode) setKeyAssist((current) => ({ mode, open: true, run: current.run + 1 }));
    return mode !== null;
  };
  const setKeyAssistOpen = (open: boolean) => setKeyAssist((current) => ({ ...current, open }));
  const setAudioKeysOpen = (open: boolean) => setAudioKeys((current) => ({ ...current, open }));
  const setInterchangeOpen = (open: boolean) => setInterchange((current) => ({ ...current, open }));
  const selectedLayer = comp?.layers.find(
    (layer) => layer.id === snapshot?.project.selectedLayers[0],
  );
  const propertyContext =
    comp && selectedLayer && snapshot
      ? {
          comp: comp.id,
          layer: selectedLayer.id,
          projectGeneration,
          revision: previewRevision,
          layerName: selectedLayer.name,
          selectedKeys: snapshot.project.selectedKeys,
          selectedLayerCount: snapshot.project.selectedLayers.length,
          layers: comp.layers,
          time: snapshot.project.time,
          frameRate: comp.frameRate,
          duration: comp.duration,
          start: selectedLayer.start,
          stretch: selectedLayer.stretch,
          busy: busy || Boolean(selectedLayer.switches?.locked),
          locked: Boolean(selectedLayer.switches?.locked),
          execute,
        }
      : null;
  const libraryStage = comp && snapshot
    ? { projectGeneration, comp: comp.id, width: comp.width, height: comp.height, busy: engineBusy || Boolean(scrub?.active), layers: comp.layers, selected: snapshot.project.selectedLayers, viewer: snapshot.viewer ?? [], highestUid: () => snapshot.layer ? highestUid(snapshot.layer.properties) : 0, execute }
    : null;
  const action = (id: string, params: Record<string, unknown> = {}) => {
    void execute(id, params);
  };
  const create = useCallback((event?: MouseEvent<HTMLButtonElement>) => {
    event?.currentTarget.focus();
    setRequest({ key: "comp.new", command: "comp.new", label: "Neue Komposition", keys: [], scope: "Komposition" });
  }, []);
  const newProject = () => { void startProject(execute); };
  const demo = () => action("file.openDemoProject");
  const runEngineCommand = (command: EngineCommand) => {
    if (command.id === "expr.search") { setExpressionSearchOpen(true); return; }
    if (command.id === "file.openDemoProject") {
      demo();
      return;
    }
    if (command.id === "file.newProject") {
      newProject();
      return;
    }
    if (command.id === "comp.close") {
      action(command.id);
      return;
    }
    if (command.id === "renderQueue.add" || command.id === "renderQueue.export") {
      openExport();
      return;
    }
    if (command.id === "variants.queue") {
      setVariantsOpen(true);
      return;
    }
    if (command.id === AUDIO_KEYFRAMES_COMMAND) {
      openAudioKeys();
      return;
    }
    if (openKeyAssist(command.id)) return;
    if (openTool(command.id)) return;
    if (isFrameExportCommand(command.id)) {
      void exportFrame();
      return;
    }
    if (isTimelineInterchangeCommand(command.id)) {
      openInterchange(command.id);
      return;
    }
    if (command.id === "comp.new") {
      create();
      return;
    }
    const binding = bindings.find((item) => item.command === command.id);
    runShortcut(binding ?? {
      key: command.id,
      command: command.id,
      label: EDITOR_COMMAND_LABELS[command.id] ?? command.label,
      keys: [],
      scope: "Editor",
    });
  };
  const runCommand = (id: string) => {
    const command = commands.find((item) => item.id === id);
    if (command?.enabled) runEngineCommand(command);
  };
  useProjectMenu({
    commands,
    bindings,
    busy,
    active,
    path: snapshot?.project.path,
    execute,
    onRequest: setRequest,
    onShortcuts: openShortcuts,
    onExport: openExport,
    onOverview: () => openOverview(),
    onHandover: openHandover,
    onRecord: openRecording,
    onCommand: runEngineCommand,
  });
  const addonDialog = useAddonDialog(() => { if (playing) togglePlayback("stop"); });
  return {
    execute,
    running,
    addonDialog,
    overviewOpen,
    setOverviewOpen,
    overviewNotice,
    openOverview,
    snapshot,
    commands,
    frame,
    error: scrub?.error ?? error,
    scrub,
    timelineBusy,
    pinnedAway,
    previewRevision,
    projectGeneration,
    projectOpenReport,
    lottieExportReport,
    incomingHandover,
    closeIncomingHandover,
    handover,
    setHandoverOpen,
    request,
    setRequest,
    expressionSearchOpen, setExpressionSearchOpen,
    revealExpression: (hit: ExpressionHit) => {
      setExpressionFilterTarget({ generation: projectGeneration, comp: hit.comp, layer: hit.layer });
      setPropertyFilter(`path:${hit.path}`); setInspectorTab("properties"); setTimelineView("layers");
      focusWorkspaceSection(".inspector");
    },
    propertyFilter: resolveExpressionFilter(propertyFilter, expressionFilterTarget, projectGeneration, comp?.id, selectedLayer?.id),
    propertyReveal,
    showAddedProperties: (addedAfter: number) => {
      const uid = snapshot?.layer ? groupAddedAfter(snapshot.layer.properties, addedAfter) : null;
      setPropertyFilter("");
      setInspectorTab("properties");
      if (uid !== null) setPropertyReveal((current) => ({ uid, run: (current?.run ?? 0) + 1 }));
    },
    clearPropertyFilter: () => { setPropertyFilter(""); setExpressionFilterTarget(null); },
    inspectorTab,
    setInspectorTab,
    libraryTab,
    setLibraryTab,
    timelineView,
    setTimelineView,
    playing,
    playbackError,
    togglePlayback,
    surface: scrub?.active ? scrub.surface : surface,
    clock,
    cache,
    previewClock: scrub?.active ? scrub.clock : clock,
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
  };
}
