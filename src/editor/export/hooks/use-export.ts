import { errorMessage } from "@/lib/error-message";
import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { loadRenderQueue } from "../../timeline/lib/render-queue";
import { useProjectCompositions } from "../../project/hooks/use-project-compositions";
import { chooseExportFolder } from "../lib/export-destination";
import { windowsOutputFilenameError } from "../../lib/windows-output-filename-error";
import {
  exportFileName,
  exportPaths,
  exportRequest,
  exportValidation,
} from "../lib/export-settings";
import { exportDefaults } from "../lib/export-defaults";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { useEngineSettings } from "@/features/settings/hooks/use-engine-settings";
import type { CompositionExportDialogProps } from "../types/export";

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
  const [name, setName] = useState(exportFileName(comp?.name ?? "Komposition"));
  const [folderDraft, setFolder] = useState<string>();
  const { settings } = useEngineSettings();
  const folder = folderDraft ?? (lastFolder || settings?.export.defaultOutputFolder || "");
  const [defaults] = useState(() => exportDefaults(useEditorSettings.getState().export));
  const [formats, setFormats] = useState(defaults.formats);
  const [options, setOptions] = useState(defaults.options);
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
    refetchInterval: (query) => (open && query.state.data?.rendering ? 400 : false),
  });
  const compositions = useProjectCompositions(project?.items);
  const compositionOptions = useMemo(() => compositions.map(item => ({ value: item.id, label: item.name })), [compositions]);
  const chosen = useMemo(() => compositions.find(item => item.id === selectedComp), [compositions, selectedComp]);
  const duration = selectedComp === comp?.id ? comp.duration : chosen?.duration;
  const paths = exportPaths(folder, name, formats);
  const validation = exportValidation(name, formats, options, duration)
    ?? paths.map(output => windowsOutputFilenameError(output.path)).find(Boolean);
  const disabled = busy || pending || choosingFolder || Boolean(queue.data?.rendering);
  const canStart = open && !disabled && queue.isSuccess && Boolean(chosen && !validation && folder.trim());
  const selectComposition = (id: number) => {
    setSelectedComp(id);
    const next = compositions.find((item) => item.id === id);
    setName(exportFileName(next?.name ?? "Komposition"));
    setOptions((current) => ({ ...current, start: "0", end: "" }));
  };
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
    try {
      const ok = await execute(
        "renderQueue.export",
        exportRequest(selectedComp, folder, name, formats, options),
      );
      if (ok) onExportStarted?.(folder);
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
    chooseFolder,
    start,
  };
}
