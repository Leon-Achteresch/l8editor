import { ArrowLeft, Film, FolderOpen, Plus, Save, SaveAll, Search } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Illustration } from "@/components/illustration/Illustration";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useSharedProjectName } from "@/features/collab/hooks/use-shared-project-name";
import { CompositionCard } from "./CompositionCard";
import { RecentProjectCard } from "./RecentProjectCard";
import { useProjectOverview } from "./hooks/use-project-overview";
import { projectFileName } from "./lib/recent-projects";
import type { ProjectOverviewProps } from "./types/project-overview";
import "./project-overview.css";

export function ProjectOverview(props: ProjectOverviewProps) {
  const state = useProjectOverview(props);
  const project = props.snapshot?.project;
  const sharedName = useSharedProjectName();
  const currentName = sharedName ? <bdi>{sharedName}</bdi> : projectFileName(project?.path);
  return <Dialog open={props.open} onOpenChange={(open) => { if (!state.pending) props.onOpenChange(open); }}>
    <DialogContent size="md" className="studio-overview" showCloseButton={!state.pending}
      onOpenAutoFocus={(event) => {
        state.opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        state.selectTab("projects");
        event.preventDefault();
        state.searchInput.current?.focus({ preventScroll: true });
      }}
      onCloseAutoFocus={(event) => {
        const focused = document.activeElement;
        if (focused instanceof HTMLElement && focused.closest('[role="dialog"]:not(.studio-overview)')) {
          event.preventDefault();
          return;
        }
        const target = state.opener.current;
        if (target?.isConnected) { event.preventDefault(); target.focus({ preventScroll: true }); }
      }}>
      <header className="studio-overview-heading">
        <DialogTitle>{state.tab === "projects" ? "Projekte" : currentName}</DialogTitle>
      </header>
      <DialogDescription className="studio-overview-description">{state.tab === "projects" ? "Ein Projekt bündelt deine Medien und deine Arbeit." : "Kompositionen teilen dieses Projekt in Abschnitte mit eigener Timeline auf."}</DialogDescription>
      <div className="studio-library">
        <div className="studio-library-toolbar">
          {state.tab === "compositions" && <Button variant="ghost" size="sm" onClick={() => state.selectTab("projects")}><ArrowLeft size={15} aria-hidden="true" />Alle Projekte</Button>}
          <label className="studio-library-search"><Search size={16} aria-hidden="true" /><Input ref={state.searchInput} type="search" aria-label={state.tab === "projects" ? "Projekte suchen" : "Kompositionen im Projekt suchen"} placeholder={state.tab === "projects" ? "Projekte suchen …" : "Im Projekt suchen …"} value={state.search} onChange={(event) => state.setSearch(event.target.value)} /></label>
        </div>

        <div className="studio-library-feedback" aria-live="polite">
          {props.notice && state.tab === "projects" && <p role="status">{props.notice}</p>}
          {state.error && <p role="alert">{state.error}</p>}
          {state.storageError && <p role="alert">{state.storageError}</p>}
          {state.pending && <p role="status">Wird ausgeführt …</p>}
        </div>

        {state.tab === "compositions" && <section className="studio-library-content" aria-label="Kompositionen im Projekt">
          <h2 className="studio-section-heading">Kompositionen im Projekt</h2>
          {state.filteredCompositions.length > 0 ? <ul className="studio-composition-grid" aria-label="Kompositionen">
            {state.filteredCompositions.map((item) => <CompositionCard key={item.id} item={item} active={props.snapshot?.comp?.id === item.id} disabled={state.disabled} onOpen={() => { void state.run("comp.open", { comp: item.id }, true); }} />)}
          </ul> : <div className="studio-library-empty"><Illustration name={state.search.trim() ? "search" : "compositions"} size={132} /><p>{state.search.trim() ? "Keine Treffer" : "Noch keine Kompositionen"}</p></div>}
        </section>}

        {state.tab === "projects" && <section className="studio-library-content" aria-label="Projekte">
          {project && <section className="studio-project-entry" aria-label="Aktuelles Projekt">
            <h2 className="studio-section-heading">Aktuelles Projekt</h2>
            <strong>{currentName}</strong>
            <div className="studio-project-entry-actions">
              <Button variant="secondary" size="sm" disabled={state.disabled} onClick={state.resumeProject}>Projekt fortsetzen</Button>
              <Button variant="ghost" size="sm" disabled={state.disabled} onClick={() => state.selectTab("compositions")}><Film size={14} aria-hidden="true" />Kompositionen verwalten<span className="studio-tab-count">{state.compositions.length}</span></Button>
            </div>
          </section>}

          <h2 className="studio-section-heading">Zuletzt geöffnet</h2>
          {state.filteredProjects.length > 0 ? <ul className="studio-recent-list" aria-label="Zuletzt verwendete Projekte">
            {state.filteredProjects.map((recent) => <RecentProjectCard key={recent.path} project={recent} folder={state.folderLabels.get(recent.path)} current={recent.path === project?.path} disabled={state.disabled}
              onRemove={() => state.removeRecent(recent.path)} onOpen={() => { if (recent.path === project?.path) state.resumeProject(); else void state.run("file.open", { path: recent.path }); }} />)}
          </ul> : <div className="studio-library-empty"><Illustration name={state.search.trim() ? "search" : "projects"} size={132} /><p>{state.search.trim() ? "Keine Treffer" : "Noch keine Projekte"}</p></div>}
        </section>}
      </div>
      <footer className="studio-overview-footer">
        <div className="studio-project-actions">
          {state.tab === "projects" ? <>
            <Button variant="secondary" disabled={state.disabled} onClick={() => state.fileAction("file.open", "Projekt öffnen")}><FolderOpen size={16} aria-hidden="true" />Öffnen …</Button>
            <Button disabled={state.disabled} onClick={() => { void state.run("file.newProject"); }}><Plus size={16} aria-hidden="true" />Neues Projekt</Button>
          </> : <Button disabled={state.disabled} onClick={() => { props.onOpenChange(false); props.onCreate(); }}><Plus size={16} aria-hidden="true" />Neue Komposition</Button>}
        </div>
        <section className="studio-current-project" aria-label="Projekt speichern">
          <span className="studio-save-status" role="status" data-dirty={project?.dirty || !project?.path} title={project?.dirty ? "Ungespeicherte Änderungen" : project?.path ? "Gespeichert" : "Noch nicht gespeichert"}><i /><span className="sr-only">{project?.dirty ? "Ungespeicherte Änderungen" : project?.path ? "Gespeichert" : "Noch nicht gespeichert"}</span></span>
          <span className="studio-current-name" title={project?.path ?? undefined}>{project ? currentName : "Kein Projekt geöffnet"}</span>
          <IconButton size="icon-sm" disabled={state.disabled} icon={<SaveAll size={15} />} title="Speichern unter …" tooltip="Speichern unter …" onClick={() => state.fileAction("file.saveAs", "Speichern unter")} />
          <IconButton size="icon-sm" disabled={state.disabled} icon={<Save size={15} />} title="Speichern" tooltip="Speichern" onClick={() => state.fileAction("file.save", "Projekt speichern")} />
        </section>
      </footer>
    </DialogContent>
  </Dialog>;
}
