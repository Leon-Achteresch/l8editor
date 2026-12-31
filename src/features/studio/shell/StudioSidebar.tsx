import { useDeferredValue, useMemo, useState } from "react";
import { Search, SquarePen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { findMeta } from "../lib/studio-lists";
import { useStudioStore } from "../lib/studio-store";
import { useFoundMessages } from "./hooks/use-found-messages";
import { sidebarRows } from "./lib/sidebar-rows";
import { useThreadListStore } from "./lib/thread-list-store";
import { StudioListMenu } from "./StudioListMenu";
import { StudioSidebarNotice } from "./StudioSidebarNotice";
import { StudioThreadList } from "./StudioThreadList";
import type { StudioSidebarProps } from "./types/studio-sidebar";
import "./studio-sidebar.css";

export function StudioSidebar({ onOpenThread, onNewThread, onOpenBeside }: StudioSidebarProps) {
  const projects = useStudioStore((state) => state.projects);
  const newVideo = useStudioStore((state) => state.activeThreadId === null && state.newThreadProject === null);
  const activeThreadId = useStudioStore((state) => state.activeThreadId);
  const running = useStudioStore((state) => state.runningThreadIds);
  const { sort, closed, projectOrder, setOpen } = useThreadListStore();
  const [query, setQuery] = useState("");
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [folded, setFolded] = useState<ReadonlyMap<string, boolean>>(new Map());
  const wanted = useDeferredValue(query);
  const { found, searching, failed } = useFoundMessages(wanted);
  const rows = useMemo(() => {
    const busy = new Set([activeThreadId, ...running].flatMap((id) => id === null ? [] : [id, findMeta(projects, id)?.parent?.thread ?? id]));
    return sidebarRows(projects, { query: wanted, closed: new Set(closed), archiveOpen, sort, projectOrder, found, unfolded: (id) => folded.get(id) ?? busy.has(id) });
  }, [projects, wanted, closed, archiveOpen, sort, projectOrder, found, folded, activeThreadId, running]);
  const groups = useMemo(() => rows.flatMap((row) => row.kind === "project" ? [row.id] : []), [rows]);
  return <div className="studio-sidebar">
    <header className="studio-sidebar-top">
      <Button variant="secondary" className="studio-new-video" data-current={newVideo || undefined} onClick={() => void onNewThread(null)}><SquarePen size={14} aria-hidden="true" />Neues Video</Button>
      <div className="studio-sidebar-search">
        <Search size={14} aria-hidden="true" />
        <Input type="search" aria-label="Projekte, Chats und Nachrichten durchsuchen" placeholder="Suchen …" value={query} onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Escape" && query) { event.preventDefault(); setQuery(""); } }} />
        <StudioListMenu projects={groups} />
      </div>
    </header>
    {rows.length ? <StudioThreadList rows={rows} query={wanted} onOpenThread={onOpenThread} onNewThread={onNewThread} onOpenBeside={onOpenBeside} onToggleProject={setOpen} onToggleArchive={() => setArchiveOpen(!archiveOpen)} onToggleAgents={(id, open) => setFolded((known) => new Map(known).set(id, open))} />
      : <StudioSidebarNotice query={query} searching={searching} />}
    {failed && <p className="studio-sidebar-notice" role="status">Nachrichten ließen sich nicht durchsuchen.</p>}
  </div>;
}
