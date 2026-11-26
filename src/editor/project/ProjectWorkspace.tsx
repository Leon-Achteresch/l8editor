import { CompositionVariant } from "./variants/CompositionVariant";
import { TextReplaceLauncher } from "./text-replace/TextReplaceLauncher";
import { SourceColorContext } from "./color-context/SourceColorContext";
import { CanvaImport } from "@/features/canva/CanvaImport";
import { useProjectSearch } from "./hooks/use-project-search";
import { useProjectCompositions } from "./hooks/use-project-compositions";
import { Input } from "@/components/ui/input";
import { useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Folder, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProjectThumbnail } from "./ProjectThumbnail";
import { layerLabelColor } from "../timeline/lib/layer-label";
import { projectItemRows } from "./lib/project-items";
import { PROJECT_ITEM_TYPE_LABELS } from "./lib/project-item-labels";
import type { ProjectWorkspaceProps } from "./types/project-workspace";

export function ProjectWorkspace(props: ProjectWorkspaceProps) {
  const { project, busy, unavailable, execute, onCreate } = props;
  const searchInput = useRef<HTMLInputElement>(null);
  useProjectSearch(searchInput);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<number[]>([]);
  const items = project?.items;
  const compositions = useProjectCompositions(items);
  const textComps = useMemo(() => compositions.map(({ id, name }) => ({ id, name })), [compositions]);
  const rows = useMemo(() => projectItemRows(items ?? [], expanded, search), [items, expanded, search]);
  const selectedRow = useMemo(() => rows.find(({ item }) => item.id === selected) ?? rows.find(({ item }) => item.type !== "Folder") ?? rows[0], [rows, selected]);
  const selectedItem = selectedRow?.item;
  return <section className="project-workspace project-panel" aria-label="Projekt und Medien">
    <div className="project-workspace-content">
      <label className="project-search"><Search size={13} aria-hidden="true" /><Input ref={searchInput} type="search" aria-label="Projekt durchsuchen" placeholder="Projekt durchsuchen" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      {project && <TextReplaceLauncher comps={textComps} generation={props.generation ?? 0} revision={props.revision ?? 0} busy={busy} execute={execute} />}
      <ul className="project-item-list">{rows.map(({ item, depth }) => <li key={item.id}>
        <Button variant="ghost" aria-pressed={selectedItem?.id === item.id} style={{ paddingLeft: 6 + depth * 12 }} onClick={() => {
          setSelected(item.id);
          if (item.type === "Folder") setExpanded((current) => current.includes(item.id) ? current.filter((folder) => folder !== item.id) : [...current, item.id]);
        }} onDoubleClick={() => { if (!busy && item.type === "Composition") void execute("comp.open", { comp: item.id }); }} onKeyDown={(event) => { if (!busy && event.key === "Enter" && item.type === "Composition") { event.preventDefault(); void execute("comp.open", { comp: item.id }); } }}>
          {item.type === "Folder" ? <span className="project-item-folder">{expanded.includes(item.id) ? <ChevronDown size={11} aria-hidden="true" /> : <ChevronRight size={11} aria-hidden="true" />}<Folder size={13} aria-hidden="true" /></span> : <ProjectThumbnail item={item} />}
          <span className="project-item-name">{item.name}</span>
          {item.type !== "Folder" && item.usageCount !== undefined && <span className="project-item-usage" aria-label={`${item.usageCount} direkte Ebenenverwendung${item.usageCount === 1 ? "" : "en"}`} title="Direkte Ebenenverwendungen im gesamten Projekt; keine Prüfung von Expressions oder Sichtbarkeit.">{item.usageCount}×</span>}
          <i aria-hidden="true" style={{ background: layerLabelColor(item.label, item.type) }} />
        </Button>
      </li>)}</ul>
      {!project ? <p role="status" className="project-list-empty">{unavailable ? "Projekt nicht verfügbar." : "Projekt wird geladen …"}</p>
        : !project.items.length ? <p className="project-list-empty">Keine Projektelemente.</p>
          : !rows.length && <p className="project-list-empty">Keine Treffer.</p>}
    </div>
    {selectedItem && <div className="project-item-preview"><ProjectThumbnail item={selectedItem} /><div><strong>{selectedItem.name}</strong><span>{PROJECT_ITEM_TYPE_LABELS[selectedItem.type] ?? selectedItem.type}{selectedItem.size ? ` · ${selectedItem.size.join(" × ")}` : ""}{selectedItem.frameRate ? ` · ${Number(selectedItem.frameRate.toFixed(2))} fps` : ""}</span></div>{selectedItem.type === "Composition" && <CompositionVariant root={selectedItem.id} name={selectedItem.name} generation={props.generation ?? 0} revision={props.revision ?? 0} busy={busy} execute={execute} />}</div>}
    {selectedItem && selectedItem.type !== "Folder" && <SourceColorContext item={selectedItem} generation={props.generation ?? 0} revision={props.revision ?? 0}/>}
    <footer className="studio-panel-bar project-workspace-footer">
      <Button size="sm" variant="ghost" disabled={busy} onClick={() => { void execute("file.import"); }}>Importieren …</Button>
      <CanvaImport execute={execute} busy={busy} />
      <span className="studio-panel-bar-spacer" />
      {onCreate && <Button size="sm" variant="secondary" disabled={busy} onClick={onCreate}><Plus size={13} aria-hidden="true" />Komposition</Button>}
    </footer>
  </section>;
}
