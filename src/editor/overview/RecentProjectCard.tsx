import { ArrowUpRight, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { projectFileName } from "./lib/recent-projects";
import type { RecentProjectCardProps } from "./types/recent-project-card";

export function RecentProjectCard({ project, folder, current, disabled, onOpen }: RecentProjectCardProps) {
  const name = projectFileName(project.path);
  return <li>
    <Button variant="ghost" className="studio-recent-project" disabled={disabled} onClick={onOpen} aria-label={folder ? `${name} (${folder}) öffnen` : `${name} öffnen`} title={project.path}>
      <span className="studio-project-symbol"><FolderOpen size={24} strokeWidth={1.4} aria-hidden="true" /></span>
      <span className="studio-recent-details"><strong>{name}</strong>{folder && <small>{folder}</small>}</span>
      <span className="studio-recent-date">{current ? "Geöffnet" : new Date(project.openedAt).toLocaleDateString("de-DE", { day: "numeric", month: "short", year: "numeric" })}</span>
      <ArrowUpRight size={16} aria-hidden="true" />
    </Button>
  </li>;
}
