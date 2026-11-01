import { useState } from "react";
import { ChevronDown, ChevronRight, File, Film, Folder, Menu, Search } from "lucide-react";
import { MotionButton } from "@/components/interaction/MotionButton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ProjectThumbnail } from "./ProjectThumbnail";
import { ProjectPanel } from "../project-panel";
import { layerLabelColor } from "../timeline/lib/layer-label";
import { projectItemRows } from "./lib/project-items";
import type { ProjectWorkspaceProps } from "./types/project-workspace";

export function ProjectWorkspace(props: ProjectWorkspaceProps) {
  const { project, busy, execute } = props;
  const [tab, setTab] = useState("project");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<number[]>([]);
  const selectedItem = project?.items.find((item) => item.id === selected) ?? project?.items.find((item) => item.type !== "Folder");
  const rows = projectItemRows(project?.items ?? [], expanded, search);
  return <aside className="project-workspace project-panel" aria-label="Projekt und Medien">
    <Tabs className="project-workspace-layout" value={tab} onValueChange={setTab}>
    <TabsList className="project-workspace-tabs" aria-label="Projektbereiche">
      <TabsTrigger value="project">Projekt<Menu size={12} aria-hidden="true" /></TabsTrigger>
      <TabsTrigger value="actions">Dateien & Ebenen</TabsTrigger>
    </TabsList>
    <TabsContent className="project-workspace-content" value="actions"><ProjectPanel {...props} /></TabsContent>
    <TabsContent className="project-workspace-content" value="project">
        <div className="project-item-preview">{selectedItem ? <><ProjectThumbnail item={selectedItem} /><div><strong>{selectedItem.name}</strong><span>{selectedItem.type}</span>{selectedItem.size && <span>{selectedItem.size.join(" × ")}{selectedItem.frameRate ? ` · ${Number(selectedItem.frameRate.toFixed(2))} fps` : ""}</span>}</div></> : <span>Wähle ein Element für Details.</span>}</div>
        <label className="reference-project-search"><Search size={12} aria-hidden="true" /><input type="search" aria-label="Projekt durchsuchen" placeholder="Projekt durchsuchen" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <div className="reference-asset-columns" aria-hidden="true"><span>Name</span><span>◆</span><span>Typ</span></div>
        <ul className="reference-asset-list">{rows.map(({ item, depth }) => <li key={item.id}>
          <MotionButton variant="ghost" aria-pressed={selectedItem?.id === item.id} disabled={busy} style={{ paddingLeft: 8 + depth * 12 }} onClick={() => {
            setSelected(item.id);
            if (item.type === "Folder") setExpanded((current) => current.includes(item.id) ? current.filter((folder) => folder !== item.id) : [...current, item.id]);
          }} onDoubleClick={() => { if (item.type === "Composition") void execute("comp.open", { comp: item.id }); }} onKeyDown={(event) => { if (event.key === "Enter" && item.type === "Composition") { event.preventDefault(); void execute("comp.open", { comp: item.id }); } }}>
            <span className="reference-asset-name">{item.type !== "Folder" && <ProjectThumbnail item={item} />}{item.type === "Folder" ? <>{expanded.includes(item.id) ? <ChevronDown size={9} /> : <ChevronRight size={9} />}<Folder size={12} /></> : item.type === "Composition" ? <Film size={12} /> : <File size={12} />}<span>{item.name}<small>{item.type === "Composition" ? "Komposition" : item.type === "Folder" ? "Ordner" : item.type}</small></span></span>
            <i style={{ background: layerLabelColor(item.label, item.type) }} /><span className="reference-asset-type">{item.type === "Composition" ? "Komposition" : item.type === "Folder" ? "Ordner" : item.type}</span>
          </MotionButton>
        </li>)}</ul>
        {search && !rows.length && <p className="reference-project-empty">Keine Treffer.</p>}
        {!project?.items.length && <p className="reference-project-empty">Keine Projektelemente.</p>}
    </TabsContent>
    </Tabs>
    <footer className="project-workspace-footer"><span>{project?.items.length ?? 0} Elemente</span><MotionButton size="small" variant="ghost" onClick={() => setTab(tab === "project" ? "actions" : "project")}>{tab === "project" ? "Importieren …" : "Zur Projektliste"}</MotionButton></footer>
  </aside>;
}
