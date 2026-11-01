import { FileImage, Folder, Music2 } from "lucide-react";
import { useProjectThumbnail } from "./hooks/use-project-thumbnail";
import type { ProjectThumbnailProps } from "./types/project-thumbnail";

export function ProjectThumbnail({ item }: ProjectThumbnailProps) {
  const { data, isPending, isError } = useProjectThumbnail(item);
  const Icon = item.type === "Folder" ? Folder : item.size ? FileImage : Music2;
  return <span className="project-thumbnail" aria-label={isError ? "Vorschau nicht verfügbar" : undefined}>
    {data ? <img src={data} alt={`Vorschau: ${item.name}`} /> : <Icon size={22} strokeWidth={1.25} aria-hidden="true" />}
    {isPending && item.type !== "Folder" && <span className="project-thumbnail-status">Lädt …</span>}
    {isError && <span className="project-thumbnail-status">Keine Vorschau</span>}
  </span>;
}
