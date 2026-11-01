import { Check, Film, FolderOpen, Layers3, Plus, Save, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CompositionCard } from "./CompositionCard";
import { RecentProjectCard } from "./RecentProjectCard";
import { useProjectOverview } from "./hooks/use-project-overview";
import { projectFileName } from "./lib/recent-projects";
import type { ProjectOverviewProps } from "./types/project-overview";
import "./project-overview.css";

export function ProjectOverview(props: ProjectOverviewProps) {
  const state = useProjectOverview(props);
  const project = props.snapshot?.project;
  return <Dialog open={props.open} onOpenChange={(open) => { if (!state.pending) props.onOpenChange(open); }}>
    <DialogContent className="studio-overview" showCloseButton={!state.pending}
      onOpenAutoFocus={(event) => {
        state.opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        state.setSearch("");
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
        <span className="studio-overview-eyebrow"><Layers3 size={15} aria-hidden="true" /> L8 STUDIO</span>
        <DialogTitle>Dein nächster Schnitt.</DialogTitle>
        <DialogDescription>Projekte und Kompositionen an einem Ort.</DialogDescription>
      </header>

      <section className="studio-active-project" aria-label="Aktuelles Projekt">
        <span className="studio-project-symbol"><FolderOpen size={25} strokeWidth={1.5} aria-hidden="true" /></span>
        <div className="studio-active-details">
          <span>AKTUELLES PROJEKT</span>
          <h2 title={project?.path ?? undefined}>{projectFileName(project?.path)}</h2>
          <span className="studio-save-status" role="status" data-dirty={project?.dirty || !project?.path}>
            {project ? <>{project.dirty || !project.path ? <i /> : <Check size={12} aria-hidden="true" />}{project.dirty ? "Ungespeicherte Änderungen" : project.path ? "Gespeichert" : "Noch nicht gespeichert"}</> : "Kein Projekt verbunden"}
          </span>
        </div>
        <div className="studio-project-actions">
          <Button variant="ghost" disabled={state.disabled} onClick={() => state.fileAction("file.saveAs", "Speichern unter")}>Speichern unter …</Button>
          <Button variant="outline" disabled={state.disabled} onClick={() => state.fileAction("file.save", "Projekt speichern")}><Save size={15} aria-hidden="true" />Speichern</Button>
        </div>
      </section>

      <Tabs defaultValue="compositions" className="studio-library">
        <div className="studio-library-toolbar">
          <TabsList aria-label="Studio-Bereiche">
            <TabsTrigger value="compositions"><Film size={15} aria-hidden="true" />Kompositionen<span className="studio-tab-count">{state.compositions.length}</span></TabsTrigger>
            <TabsTrigger value="projects"><FolderOpen size={15} aria-hidden="true" />Projekte<span className="studio-tab-count">{state.projects.length}</span></TabsTrigger>
          </TabsList>
          <label className="studio-library-search"><Search size={16} aria-hidden="true" /><Input ref={state.searchInput} type="search" aria-label="Projekte und Kompositionen suchen" placeholder="Suchen …" value={state.search} onChange={(event) => state.setSearch(event.target.value)} /></label>
        </div>

        <div className="studio-library-feedback" aria-live="polite">
          {state.error && <p role="alert">{state.error}</p>}
          {state.storageError && <p role="alert">{state.storageError}</p>}
          {state.pending && <p role="status">Wird ausgeführt …</p>}
        </div>

        <TabsContent value="compositions" className="studio-library-content">
          <div className="studio-section-heading"><div><h2>Kompositionen</h2><p>Im aktuellen Projekt</p></div>
            <Button disabled={state.disabled} onClick={() => { props.onOpenChange(false); props.onCreate(); }}><Plus size={16} aria-hidden="true" />Neue Komposition</Button>
          </div>
          {state.filteredCompositions.length > 0 ? <ul className="studio-composition-grid" aria-label="Kompositionen">
            {state.filteredCompositions.map((item) => <CompositionCard key={item.id} item={item} active={props.snapshot?.comp?.id === item.id} disabled={state.disabled} onOpen={() => { void state.run("comp.open", { comp: item.id }, true); }} />)}
          </ul> : <div className="studio-library-empty"><Film size={32} strokeWidth={1.2} aria-hidden="true" /><h3>{state.search.trim() ? "Keine passenden Kompositionen" : "Platz für deine erste Idee."}</h3><p>{state.search.trim() ? "Versuche einen anderen Suchbegriff." : "Erstelle eine Komposition oder öffne ein Projekt."}</p></div>}
        </TabsContent>

        <TabsContent value="projects" className="studio-library-content">
          <div className="studio-section-heading"><div><h2>Zuletzt verwendet</h2><p>Auf diesem Gerät</p></div>
            <div className="studio-project-actions"><Button variant="outline" disabled={state.disabled} onClick={() => { void state.run("file.newProject"); }}><Plus size={16} aria-hidden="true" />Neues Projekt</Button><Button disabled={state.disabled} onClick={() => state.fileAction("file.open", "Projekt öffnen")}><FolderOpen size={16} aria-hidden="true" />Projekt öffnen …</Button></div>
          </div>
          {state.filteredProjects.length > 0 ? <ul className="studio-recent-list" aria-label="Zuletzt verwendete Projekte">
            {state.filteredProjects.map((recent) => <RecentProjectCard key={recent.path} project={recent} current={recent.path === project?.path} disabled={state.disabled} onOpen={() => { void state.run("file.open", { path: recent.path }); }} />)}
          </ul> : <div className="studio-library-empty"><FolderOpen size={32} strokeWidth={1.2} aria-hidden="true" /><h3>{state.search.trim() ? "Keine passenden Projekte" : "Deine Projekte beginnen hier."}</h3><p>{state.search.trim() ? "Versuche einen anderen Suchbegriff." : "Geöffnete und gespeicherte Projekte erscheinen hier."}</p></div>}
        </TabsContent>
      </Tabs>
      <footer className="studio-overview-footer"><span>Ungespeicherte Änderungen werden vor einem Projektwechsel abgefragt.</span><Button variant="ghost" disabled={state.pending} onClick={() => props.onOpenChange(false)}>Zurück zum Editor <kbd>Esc</kbd></Button></footer>
    </DialogContent>
  </Dialog>;
}
