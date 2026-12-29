import { errorMessage } from "@/lib/error-message";
import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { loadRenderQueue } from "../../timeline/lib/render-queue";
import { useProjectCompositions } from "../../project/hooks/use-project-compositions";
import { chooseExportFolder } from "../lib/export-destination";
import { confirmReplacement } from "../lib/confirm-replacement";
import { windowsOutputFilenameError } from "../../lib/windows-output-filename-error";
import {
  exportFileName,
  exportPaths,
  exportRequest,
  exportValidation,
} from "../lib/export-settings";
import { newestExportId } from "../lib/finished-exports";
import { lastExportFolder } from "../lib/last-export-folder";
import { exportDefaults } from "../lib/export-defaults";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { useEngineSettings } from "@/features/settings/hooks/use-engine-settings";
import { EXPORT_PRESETS, OWN_EXPORT_SETTINGS, presetFormatHint, presetOptions } from "../lib/export-presets";
import { extraExports, sameNameProblem } from "../lib/export-jobs";
import type { CompositionExportDialogProps, ExportFrameSize, ExportOptions } from "../types/export";

export function useExport({
  project,
  open,
  comp,
  execute,
  busy,
  lastFolder = "",
  onExportStarted,
}: Omit<CompositionExportDialogProps, "onOpenChange" | "engineError">) {
  const [selectedComp, setSelectedComp] = useState(comp?.id ?? 0);
  const [typedName, setName] = useState<string>();
  const [folderDraft, setFolder] = useState<string>();
  const { settings } = useEngineSettings();
  const [remembered] = useState(lastExportFolder);
  const folder = folderDraft ?? (lastFolder || settings?.export.defaultOutputFolder || remembered);
  const [defaults] = useState(() => exportDefaults(useEditorSettings.getState().export));
  const [formats, setFormatChoice] = useState(defaults.formats);
  const [options, setOptionChoice] = useState(defaults.options);
  const [preset, setPreset] = useState(OWN_EXPORT_SETTINGS);
  const [extraComps, setExtraComps] = useState<number[]>([]);
  const setFormats = (change: (current: string[]) => string[]) => { setPreset(OWN_EXPORT_SETTINGS); setFormatChoice(change); };
  const setOptions = (next: ExportOptions) => { setPreset(OWN_EXPORT_SETTINGS); setOptionChoice(next); };
  const [choosingFolder, setChoosingFolder] = useState(false);
  const choosing = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = useRef(false);
  const queryClient = useQueryClient();
  const queue = useQuery({
    queryKey: ["engine", "render-queue"],
    queryFn: loadRenderQueue,
    enabled: open,
    retry: false,
    staleTime: 0,
    refetchInterval: (query) => (open && query.state.data?.rendering ? 400 : false),
  });
  const compositions = useProjectCompositions(project?.items);
  const compositionOptions = useMemo(() => compositions.map(item => ({ value: item.id, label: item.name })), [compositions]);
  const chosen = useMemo(() => compositions.find(item => item.id === selectedComp), [compositions, selectedComp]);
  const name = typedName ?? exportFileName((selectedComp === comp?.id ? comp.name : chosen?.name) ?? "Komposition");
  const duration = selectedComp === comp?.id ? comp.duration : chosen?.duration;
  const sizeOf = (id: number): ExportFrameSize | null => {
    if (id === comp?.id) return { width: comp.width, height: comp.height, frameRate: comp.frameRate };
    const item = compositions.find((entry) => entry.id === id);
    return item?.size ? { width: item.size[0], height: item.size[1], frameRate: item.frameRate ?? 30 } : null;
  };
  const size = sizeOf(selectedComp);
  const optionsFor = (id: number, base: ExportOptions) => preset === OWN_EXPORT_SETTINGS ? base : presetOptions(preset, base, sizeOf(id));
  const moreCompositions = useMemo(() => compositions.filter((item) => item.id !== selectedComp).map((item) => ({ id: item.id, name: item.name })), [compositions, selectedComp]);
  const extras = extraExports(moreCompositions, extraComps);
  const paths = [exportPaths(folder, name, formats), ...extras.map((extra) => exportPaths(folder, extra.name, formats))].flat();
  const validation = exportValidation(name, formats, options, duration)
    ?? sameNameProblem(name, extras)
    ?? paths.map(output => windowsOutputFilenameError(output.path)).find(Boolean);
  const disabled = busy || pending || choosingFolder || Boolean(queue.data?.rendering);
  const canStart = open && !disabled && queue.isSuccess && Boolean(chosen && !validation && folder.trim());
  const selectComposition = (id: number) => {
    setSelectedComp(id);
    setName(undefined);
    setExtraComps((current) => current.filter((extra) => extra !== id));
    setOptionChoice((current) => optionsFor(id, { ...current, start: "0", end: "" }));
  };
  const choosePreset = (id: string) => {
    setPreset(id);
    const next = EXPORT_PRESETS.find((item) => item.id === id);
    if (!next) return;
    setFormatChoice([next.format]);
    setOptionChoice((current) => presetOptions(id, current, size));
  };
  const formatHint = size ? presetFormatHint(EXPORT_PRESETS.find((item) => item.id === preset), size) : null;
  const chooseFolder = async () => {
    if (disabled || choosing.current) return;
    choosing.current = true;
    setChoosingFolder(true);
    setError(null);
    try {
      const path = await chooseExportFolder();
      if (path) setFolder(path);
    } catch (cause) {
      setError(errorMessage(cause, "Export fehlgeschlagen."));
    } finally { choosing.current = false; setChoosingFolder(false); }
  };
  const start = async () => {
    if (!canStart || locked.current || choosing.current) return;
    locked.current = true;
    setPending(true);
    setError(null);
    const since = newestExportId(queue.data?.items ?? []);
    try {
      const request = extras.length
        ? { jobs: [exportRequest(selectedComp, folder, name, formats, options), ...extras.map((extra) => exportRequest(extra.id, folder, extra.name, formats, { ...optionsFor(extra.id, options), timeSpan: options.timeSpan === "custom" ? "comp" : options.timeSpan }))] }
        : exportRequest(selectedComp, folder, name, formats, options);
      if (!await confirmReplacement(request)) return;
      const ok = await execute("renderQueue.export", request);
      if (ok) onExportStarted?.(folder, since);
      else
        setError(
          "Export konnte nicht gestartet werden. Bitte die Fehlermeldung im Editor prüfen.",
        );
      await queryClient.invalidateQueries({
        queryKey: ["engine", "render-queue"],
      });
    } catch (cause) {
      setError(errorMessage(cause, "Export fehlgeschlagen."));
    } finally {
      locked.current = false;
      setPending(false);
    }
  };
  return {
    selectedComp,
    selectComposition,
    compositionOptions,
    canStart,
    name,
    setName,
    folder,
    setFolder,
    formats,
    setFormats,
    options,
    setOptions,
    pending,
    error,
    queue,
    disabled,
    validation,
    paths,
    preset,
    choosePreset,
    formatHint,
    moreCompositions,
    extraComps,
    setExtraComps,
    exportCount: extras.length + 1,
    chooseFolder,
    start,
  };
}
