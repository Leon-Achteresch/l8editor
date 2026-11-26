import { useState } from "react";
import { ExportDialog } from "./ExportDialog";
import type { ExportDialogProps } from "./types/export";

export function ProjectExportDialog(props: ExportDialogProps) {
  const [lastFolder, setLastFolder] = useState("");
  if (!props.comp) return null;
  return <ExportDialog key={props.comp.id} {...props} lastFolder={lastFolder} onExportStarted={setLastFolder} />;
}
