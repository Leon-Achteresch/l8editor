import { ArrowUpRight, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { projectFileName } from "./lib/recent-projects";
import type { RecentProjectCardProps } from "./types/recent-project-card";

export function RecentProjectCard({ project, current, disabled, onOpen }: RecentProjectCardProps) {
  return <li>
    <Button variant="outline" className="studio-recent-project" disabled={disabled || current} onClick={onOpen} aria-label={`${projectFileName(project.path)} öffnen`}>
      <span className="studio-project-symbol"><FolderOpen size={24} strokeWidth={1.4} aria-hidden="true" /></span>
      <span className="studio-recent-details"><strong>{projectFileName(project.path)}</strong><span title={project.path}>{project.path}</span></span>
      <span className="studio-recent-date">{current ? "Aktuelles Projekt" : new Date(project.openedAt).toLocaleDateString("de-DE", { day: "numeric", month: "short", year: "numeric" })}</span>
      <ArrowUpRight size={16} aria-hidden="true" />
    </Button>
  </li>;
}
