import { FolderOpen, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useExportActivityStore } from "@/stores/export-activity-store";
import { canViewExport, openExport } from "../lib/open-export";
import { exportsSince, finishedExports } from "./lib/finished-exports";
import type { ExportResultActionsProps } from "./types/progress";

export function ExportResultActions({ items }: ExportResultActionsProps) {
  const since = useExportActivityStore((state) => state.since);
  const paths = finishedExports(exportsSince(items, since));
  const last = paths.at(-1);
  if (!last) return null;
  return <div className="export-result-actions">
    {paths.length === 1 && canViewExport(last) && <Button size="sm" variant="secondary" onClick={() => { void openExport(last, false); }}><Play aria-hidden="true" />Ansehen</Button>}
    <Button size="sm" variant="secondary" onClick={() => { void openExport(last, true); }}><FolderOpen aria-hidden="true" />Ordner öffnen</Button>
  </div>;
}
