import { errorMessage } from "@/lib/error-message";
import { useLottieExportReport } from "../export/hooks/use-lottie-export-report";
import { editorStage } from "@/lib/editor-stage";
import { useEditorStageStore } from "@/stores/editor-stage-store";
import { useProjectStore } from "@/stores/project-store";
import { useEditorVisible } from "./use-editor-visible";
import { useEngineChanged } from "./use-engine-changed";
import { useCommandActivity } from "./use-command-activity";
import { useCallback, useEffect, useRef, useState } from "react";
import { replaceEqualDeep } from "@tanstack/react-query";
import { engineCall, frameSchema } from "../lib/engine";
import { changesShortcutBindings, preservesEditorFrame, readEditorState } from "../lib/editor-state";
import type { ProjectOpenReport } from "../project/types/project-open-report";
import type { ShortcutBinding } from "../shortcuts/types/shortcuts";
import type { EditorState, EngineCommand, Snapshot } from "../types/editor";
import { isTauri } from "@tauri-apps/api/core";
import { isFileDialogCommand, resolveFileCommand } from "@/features/desktop/lib/file-dialogs";
import { isHandoverPackage } from "@/features/desktop/lib/project-files";
import { mayOpenProject } from "@/features/desktop/lib/background-answers";
import { protectUnsavedProject } from "@/features/desktop/lib/project-safety";
import { registerDesktopCommands } from "@/features/desktop/lib/editor-commands";
import type { EditorFrame, EditorPixels } from "../types/frame";
import { createEditorCommandQueue } from "../lib/editor-command-queue";
import { EDITOR_COMMAND_LABELS } from "../lib/editor-command-labels";
import { updateEditor } from "../lib/editor-update";
import { announceFittedComp, fitEmptyCompMode } from "../lib/fit-empty-comp";
import { commitEditorDrafts, EDITOR_COMMAND_IDLE, EDITOR_SAVED_STATE, isEditorDraftCommit } from "../lib/editor-draft-commit";

const ENGINE_FAILURE = "Engine-Aufruf fehlgeschlagen.";
const REFRESH_COMMAND = "project.summary";
const PROJECT_REPLACEMENT_COMMANDS = new Set(["file.open", "file.openDemoProject", "file.newProject", "file.revert"]);

export function useEditor() {
  const visible = useEditorVisible();
  const { lottieExportReport, prepareLottieExport, clearLottieExport, acceptLottieExport } = useLottieExportReport();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [commands, setCommands] = useState<EngineCommand[]>([]);
  const [bindings, setBindings] = useState<ShortcutBinding[]>([]);
  const [frame, setFrame] = useState<EditorFrame | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { busy, running, begin, finish } = useCommandActivity();
  const [previewRevision, setPreviewRevision] = useState(0);
  const [projectOpenReport, setProjectOpenReport] = useState<ProjectOpenReport | null>(null);
  const [projectGeneration, setProjectGeneration] = useState(0);
  const [incomingHandovers, setIncomingHandovers] = useState<string[]>([]);
  const closeIncomingHandover = useCallback(() => setIncomingHandovers((current) => current.slice(1)), []);
  const currentProjectGeneration = useRef(0);
  const currentSnapshot = useRef<Snapshot | null>(null);
  const frameCurrent = useRef(false);
  const frameOutdated = useRef(false);
  const bindingsLoaded = useRef(false);
  const refreshFailed = useRef(false);
  const commandsRevision = useRef<number | undefined>(undefined);
  const frameRevision = useRef<number | undefined>(undefined);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; frameCurrent.current = false; useEditorStageStore.getState().setStage("empty"); }; }, []);
  const applyState = useCallback((state: EditorState, pixels?: EditorPixels) => {
    if (!state.commands && (state.commandsRevision === undefined || state.commandsRevision !== commandsRevision.current)) {
      throw new Error("Die Befehlsliste ist nicht synchron. Bitte erneut versuchen.");
    }
    if (state.raster?.reused && (state.raster.revision === undefined || state.raster.revision !== frameRevision.current)) {
      throw new Error("Die Editorvorschau ist nicht synchron. Bitte erneut versuchen.");
    }
    const next = replaceEqualDeep(currentSnapshot.current, state.snapshot);
    if (currentSnapshot.current?.project.path !== next.project.path) { setProjectOpenReport(null); clearLottieExport(); }
    const previous = currentSnapshot.current;
    const sourceChanged = (previous?.viewerPin?.comp ?? previous?.comp?.id) !== (next.viewerPin?.comp ?? next.comp?.id);
    if (sourceChanged && !state.raster?.reused) { setFrame(null); frameCurrent.current = false; frameRevision.current = undefined; }
    setSnapshot(next);
    useEditorStageStore.getState().setStage(editorStage(next));
    useProjectStore.getState().setProject(next.project.path, next.project.epoch ?? 0);
    currentSnapshot.current = next;
    if (state.commands) {
      const nextCommands = state.commands;
      setCommands((previous) => replaceEqualDeep(previous, nextCommands));
      commandsRevision.current = state.commandsRevision;
    }
    if (state.bindings) {
      const nextBindings = state.bindings.commands.map((binding) => ({ ...binding, label: EDITOR_COMMAND_LABELS[binding.command] ?? binding.label }));
      setBindings((previous) => replaceEqualDeep(previous, nextBindings));
      bindingsLoaded.current = true;
    }
    if (pixels || state.frame) { setFrame(pixels ?? state.frame?.src ?? null); frameCurrent.current = true; frameRevision.current = state.raster?.revision; }
    else if (state.raster?.reused) frameCurrent.current = true;
    else if (state.error) frameCurrent.current = false;
    if (state.error) setError(state.error);
  }, [clearLottieExport]);
  const refresh = useCallback(async (refreshBindings: boolean) => {
    const state = await readEditorState(await engineCall("l8.editorState", { bindings: !bindingsLoaded.current || refreshBindings }));
    applyState(state);
    const pin = state.snapshot.viewerPin;
    if (!state.snapshot.comp && !pin) return;
    const image = frameSchema.parse(await engineCall("l8.frame", pin ? { viewerPin: pin.comp } : { time: state.snapshot.project.time }));
    setFrame(image.src);
    frameCurrent.current = true;
    frameRevision.current = undefined;
  }, [applyState]);
  const runCommand = useCallback(async (command: string, params: Record<string, unknown> = {}) => {
    if (!mounted.current) return false;
    const preservePreview = preservesEditorFrame(command, params);
    const refreshing = command === REFRESH_COMMAND;
    if (!refreshing) { begin(); setError(null); refreshFailed.current = false; }
    try {
      // Dispatch ordinary edits before yielding to React's busy render so the
      // native work can overlap that commit. Only file dialogs need this await.
      const resolved = isTauri() && isFileDialogCommand(command) ? await resolveFileCommand(command, params, currentSnapshot.current?.project.path) : params;
      if (!resolved) return false;
      if (command === "file.open" && typeof resolved.path === "string" && isHandoverPackage(resolved.path)) {
        const { path } = resolved;
        setIncomingHandovers((current) => current.includes(path) ? current : [...current, path]);
        return true;
      }
      if (isTauri() && command === "file.open" && !await mayOpenProject(resolved.path)) return false;
      // The outer boundary prepared drafts; waiting for this queue entry here would deadlock.
      if (isTauri() && PROJECT_REPLACEMENT_COMMANDS.has(command) && !await protectUnsavedProject("Projekt wechseln", true, { draftsPrepared: true })) return false;
      if (!mounted.current) return false;
      // An attempted replacement can change the engine even if its response is lost.
      // Clear only after dialogs/unsaved protection, so cancelling those keeps this project’s report.
      if (PROJECT_REPLACEMENT_COMMANDS.has(command)) { setProjectOpenReport(null); clearLottieExport(); }
      const importParams = command === "file.import" ? { addToComp: Boolean(currentSnapshot.current?.comp), fitEmptyComp: fitEmptyCompMode(currentSnapshot.current?.comp), fitLayers: true, ...resolved } : resolved;
      const previous = currentSnapshot.current;
      const generation = currentProjectGeneration.current;
      const render = !preservePreview || !frameCurrent.current || frameOutdated.current;
      frameOutdated.current = false;
      const update = await updateEditor({
        command, params: importParams, render,
        bindings: !bindingsLoaded.current || changesShortcutBindings(command),
        commandsRevision: commandsRevision.current ?? null,
        frameRevision: frameCurrent.current ? frameRevision.current ?? null : null,
        previous: { comp: previous?.comp?.id ?? null, time: previous?.project.time ?? null,
          ...(previous?.viewerPin ? { viewerPin: previous.viewerPin } : {}) },
      });
      if (!mounted.current) return false;
      if (command === "file.import") announceFittedComp(previous?.comp, update.state.snapshot.comp);
      const projectReplaced = PROJECT_REPLACEMENT_COMMANDS.has(command) && (update.state.commandSucceeded ?? !update.state.error);
      if (projectReplaced && !update.pixels && !update.state.frame && !update.state.raster?.reused) {
        setFrame(null); frameCurrent.current = false; frameRevision.current = undefined;
      }
      if (projectReplaced) useProjectStore.getState().markOpenedByUser(update.state.snapshot.project.epoch ?? 0);
      applyState(update.state, update.pixels);
      if (refreshing) {
        if (refreshFailed.current && !update.state.error) setError(null);
        refreshFailed.current = Boolean(update.state.error);
      }
      if (projectReplaced && update.state.projectOpenReport) setProjectOpenReport(update.state.projectOpenReport);
      if (command === "file.exportLottie" && (update.state.commandSucceeded ?? !update.state.error) && update.state.lottieExportResult) {
        if (update.state.lottieExportResult.path !== resolved.path) throw new Error("Die Lottie-Antwort gehört zu einem anderen Exportziel.");
        if (generation === currentProjectGeneration.current && previous?.project.path === update.state.snapshot.project.path) {
          acceptLottieExport(params, update.state.lottieExportResult);
        }
      }
      if (update.frameMissing) {
        frameCurrent.current = false;
        try { await refresh(false); }
        catch (cause) { setError(errorMessage(cause, ENGINE_FAILURE)); }
      }
      if (projectReplaced) { currentProjectGeneration.current += 1; setProjectGeneration(currentProjectGeneration.current); }
      if (!preservePreview && !command.startsWith("time.")) setPreviewRevision((revision) => revision + 1);
      return !update.state.error && !update.state.cancelled;
    } catch (cause) {
      frameCurrent.current = false;
      refreshFailed.current = refreshing;
      setError(errorMessage(cause, ENGINE_FAILURE));
      // A failed operation can still have produced an engine-side change.
      try { await refresh(changesShortcutBindings(command)); } catch { /* The original failure remains visible. */ }
      return false;
    } finally { if (mounted.current) finish(); }
  }, [applyState, refresh, clearLottieExport, acceptLottieExport, begin, finish]);
  const [queue] = useState(() => createEditorCommandQueue(runCommand, () => currentProjectGeneration.current));
  const execute = useCallback(async (command: string, params: Record<string, unknown> = {}) => {
    const queuedParams = command === "file.exportLottie" ? prepareLottieExport(params) : params;
    if (isFileDialogCommand(command) || PROJECT_REPLACEMENT_COMMANDS.has(command)) {
      await queue.whenIdle();
      if (!mounted.current) return false;
      try { if (!await commitEditorDrafts()) return false; }
      catch (cause) { setError(errorMessage(cause, "Die offene Eingabe konnte nicht übernommen werden.")); return false; }
    }
    return queue(command, queuedParams);
  }, [queue, prepareLottieExport]);
  useEffect(() => {
    void execute("project.summary");
  }, [execute]);
  const connected = snapshot !== null;
  useEffect(() => {
    if (!connected) return;
    const wait = (event: Event) => {
      if (isEditorDraftCommit(event)) event.detail.respond(queue.whenIdle().then(() => mounted.current));
    };
    const refresh = (event: Event) => {
      if (!isEditorDraftCommit(event)) return;
      bindingsLoaded.current = false;
      event.detail.respond(queue("project.summary"));
    };
    window.addEventListener(EDITOR_COMMAND_IDLE, wait);
    window.addEventListener(EDITOR_SAVED_STATE, refresh);
    return () => { window.removeEventListener(EDITOR_COMMAND_IDLE, wait); window.removeEventListener(EDITOR_SAVED_STATE, refresh); };
  }, [queue, connected]);
  const reloadAfterTool = useCallback(() => {
    frameOutdated.current = true;
    bindingsLoaded.current = false;
    setPreviewRevision((revision) => revision + 1);
    void queue(REFRESH_COMMAND);
  }, [queue]);
  const reportListenerFailure = useCallback((cause: unknown) => setError(errorMessage(cause, ENGINE_FAILURE)), []);
  useEngineChanged(connected, reloadAfterTool, reportListenerFailure);
  useEffect(() => {
    if (!connected || !visible) return;
    return registerDesktopCommands((command, params) => { void execute(command, params); });
  }, [execute, connected, visible]);
  return { snapshot, commands, bindings, frame, error, busy, running, execute, previewRevision, projectGeneration, projectOpenReport, lottieExportReport, incomingHandover: incomingHandovers.at(0) ?? null, closeIncomingHandover };
}
