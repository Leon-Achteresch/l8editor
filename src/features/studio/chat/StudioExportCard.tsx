import { FolderOpen, Play } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { openExport } from "@/editor/lib/open-export";
import { fileName } from "@/lib/file-name";
import { exportDetails } from "./lib/export-details";
import type { StudioExportCardProps } from "./types/studio-chat-props";

export function StudioExportCard({ exported, image }: StudioExportCardProps) {
  const name = fileName(exported.path);
  const details = exportDetails(exported);
  return <section className="studio-result" aria-label={`Video fertig: ${name}`}>
    <div className="studio-result-poster">
      {image && <img src={image} alt="" />}
      <IconButton icon={<Play size={14} fill="currentColor" />} title="Abspielen" tooltip="Video ansehen" tooltipSide="top" variant="default" onClick={() => void openExport(exported.path, false)} />
    </div>
    <div className="studio-result-text"><strong title={exported.path}>{name}</strong>{details && <span>{details}</span>}</div>
    <Button variant="outline" size="sm" onClick={() => void openExport(exported.path, true)}><FolderOpen aria-hidden="true" />Im Ordner zeigen</Button>
  </section>;
}
