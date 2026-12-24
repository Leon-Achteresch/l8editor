import { useEffect, useState } from "react";
import { useEditorSettings } from "@/stores/editor-settings-store";
import { useExportActivityStore } from "@/stores/export-activity-store";
import { ExportDialog } from "./ExportDialog";
import { rememberExportFolder } from "./lib/last-export-folder";
import type { ExportDialogProps } from "./types/export";

export function ProjectExportDialog(props: ExportDialogProps) {
  const [lastFolder, setLastFolder] = useState("");
  const defaults = useEditorSettings((state) => state.export);
  const started = (folder: string, since: number) => {
    setLastFolder(folder);
    rememberExportFolder(folder);
    useExportActivityStore.getState().start(since);
  };
  useEffect(() => useExportActivityStore.getState().reset, []);
  if (!props.comp) return null;
  return <ExportDialog key={`${props.comp.id}:${JSON.stringify(defaults)}`} {...props} lastFolder={lastFolder} onExportStarted={started} />;
}
