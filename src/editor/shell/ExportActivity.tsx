import { useExportActivity } from "./hooks/use-export-activity";
import type { ExportActivityProps } from "./types/export-activity";

export function ExportActivity({ dialogOpen }: ExportActivityProps) {
  const percent = useExportActivity(dialogOpen);
  return <span className="export-activity" title="Export läuft. Klick für Details.">Export {percent} %</span>;
}
