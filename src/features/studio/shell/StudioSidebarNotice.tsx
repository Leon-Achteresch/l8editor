import { Button } from "@/components/ui/button";
import { useStudioStore } from "../lib/studio-store";
import { StudioSidebarLoading } from "./StudioSidebarLoading";
import type { StudioSidebarNoticeProps } from "./types/studio-sidebar";

export function StudioSidebarNotice({ query, searching }: StudioSidebarNoticeProps) {
  const status = useStudioStore((state) => state.projectsStatus);
  const error = useStudioStore((state) => state.projectsError);
  const empty = useStudioStore((state) => state.projects.length === 0);
  const loadProjects = useStudioStore((state) => state.loadProjects);
  if (status === "failed") return <div className="studio-sidebar-notice" role="alert">
    <p>{error}</p>
    <Button variant="secondary" size="sm" onClick={() => void loadProjects()}>Erneut versuchen</Button>
  </div>;
  if (status === "loading" && empty) return <StudioSidebarLoading />;
  if (query.trim() && searching) return <p className="studio-sidebar-notice" role="status">Sucht …</p>;
  if (query.trim()) return <p className="studio-sidebar-notice" role="status">Nichts gefunden für „{query.trim()}“.</p>;
  return <p className="studio-sidebar-notice">Noch keine Chats. Beschreib in der Mitte dein erstes Video.</p>;
}
