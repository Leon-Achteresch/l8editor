import { useDeferredValue, useMemo, useState } from "react";
import { Search, SquarePen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStudioStore } from "../lib/studio-store";
import { sidebarRows } from "./lib/sidebar-rows";
import { StudioSidebarNotice } from "./StudioSidebarNotice";
import { StudioThreadList } from "./StudioThreadList";
import type { StudioSidebarProps } from "./types/studio-sidebar";
import "./studio-sidebar.css";

export function StudioSidebar({ onOpenThread, onNewThread }: StudioSidebarProps) {
  const projects = useStudioStore((state) => state.projects);
  const newVideo = useStudioStore((state) => state.activeThreadId === null && state.newThreadProject === null);
  const [query, setQuery] = useState("");
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const [archiveOpen, setArchiveOpen] = useState(false);
  const wanted = useDeferredValue(query);
  const rows = useMemo(() => sidebarRows(projects, { query: wanted, closed, archiveOpen }), [projects, wanted, closed, archiveOpen]);
  const toggleProject = (key: string, open: boolean) => setClosed((current) => {
    const next = new Set(current);
    if (open) next.delete(key);
    else next.add(key);
    return next;
  });
  return <div className="studio-sidebar">
    <header className="studio-sidebar-top">
      <Button variant="secondary" className="studio-new-video" data-current={newVideo || undefined} onClick={() => void onNewThread(null)}><SquarePen size={14} aria-hidden="true" />Neues Video</Button>
      <div className="studio-sidebar-search">
        <Search size={14} aria-hidden="true" />
        <Input type="search" aria-label="Projekte und Chats durchsuchen" placeholder="Suchen …" value={query} onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Escape" && query) { event.preventDefault(); setQuery(""); } }} />
      </div>
    </header>
    {rows.length ? <StudioThreadList rows={rows} query={wanted} onOpenThread={onOpenThread} onNewThread={onNewThread} onToggleProject={toggleProject} onToggleArchive={() => setArchiveOpen(!archiveOpen)} /> : <StudioSidebarNotice query={query} />}
  </div>;
}
