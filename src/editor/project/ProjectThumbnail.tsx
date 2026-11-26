import { useState } from "react";
import { FileImage, Folder, Music2 } from "lucide-react";
import { useProjectThumbnail } from "./hooks/use-project-thumbnail";
import type { ProjectThumbnailProps } from "./types/project-thumbnail";

export function ProjectThumbnail({ item }: ProjectThumbnailProps) {
  const { ref, data, isLoading, isError } = useProjectThumbnail(item);
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const unavailable = isError || Boolean(data && failedSource === data);
  const Icon = item.type === "Folder" ? Folder : item.size ? FileImage : Music2;
  return <span ref={ref} className="project-thumbnail" aria-label={unavailable ? "Vorschau nicht verfügbar" : undefined}>
    {data && !unavailable ? <img src={data} alt={`Vorschau: ${item.name}`} onError={() => setFailedSource(data)} /> : <Icon size={22} strokeWidth={1.25} aria-hidden="true" />}
    {isLoading && <span className="project-thumbnail-status">Lädt …</span>}
    {unavailable && <span className="project-thumbnail-status">Keine Vorschau</span>}
  </span>;
}
