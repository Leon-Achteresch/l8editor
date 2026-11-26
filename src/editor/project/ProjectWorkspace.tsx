import { CompositionVariant } from "./variants/CompositionVariant";
import { TextReplaceLauncher } from "./text-replace/TextReplaceLauncher";
import { SourceColorContext } from "./color-context/SourceColorContext";
import { CanvaImport } from "@/features/canva/CanvaImport";
import { useProjectSearch } from "./hooks/use-project-search";
import { useProjectCompositions } from "./hooks/use-project-compositions";
import { Input } from "@/components/ui/input";
import { useMemo } from "react";
import { useSearchResultNavigation } from "../hooks/use-search-result-navigation";
import { FolderTree, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProjectThumbnail } from "./ProjectThumbnail";
import { ProjectUsageMenu } from "./usage/ProjectUsageMenu";
import { ProjectItemEntry } from "./ProjectItemEntry";
import { useProjectItemBrowser } from "./hooks/use-project-item-browser";
import { PROJECT_ITEM_TYPE_LABELS } from "./lib/project-item-labels";
import type { ProjectWorkspaceProps } from "./types/project-workspace";

export function ProjectWorkspace(props: ProjectWorkspaceProps) {
  const { project, busy, unavailable, execute, onCreate } = props;
  const items = project?.items;
  const compositions = useProjectCompositions(items);
  const textComps = useMemo(() => compositions.map(({ id, name }) => ({ id, name })), [compositions]);
  const { index, search, setSearch, rows, selectedRow, selectedButton, select, setSelected, expanded, reveal } = useProjectItemBrowser(items);
  const { searchInput, results, resultsId, navigate } = useSearchResultNavigation(rows, "button", row => setSelected(row.item.id));
  useProjectSearch(searchInput);
  const selectedItem = selectedRow?.item;
  const showUsage = selectedItem && selectedItem.type !== "Folder" && selectedItem.usageCount !== 0;
  return <section className="project-workspace project-panel" aria-label="Projekt und Medien">
    <div className="project-workspace-content">
      <label className="project-search"><Search size={13} aria-hidden="true" /><Input ref={searchInput} type="search" aria-controls={resultsId} aria-keyshortcuts="ArrowDown ArrowUp" onKeyDown={navigate} aria-label="Projekt durchsuchen" placeholder="Projekt durchsuchen" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      {project && <TextReplaceLauncher comps={textComps} generation={props.generation ?? 0} revision={props.revision ?? 0} busy={busy} execute={execute} />}
      <ul className="project-item-list" id={resultsId} ref={results} aria-label="Projektelemente" onKeyDown={navigate}>{rows.map(row => <ProjectItemEntry key={row.item.id} row={row}
        expanded={expanded.has(row.item.id)} selected={selectedItem?.id === row.item.id}
        buttonRef={selectedItem?.id === row.item.id ? selectedButton : undefined} onSelect={() => select(row.item)}
        onOpen={!busy && row.item.type === "Composition" ? () => { void execute("comp.open", { comp: row.item.id }); } : undefined} />)}</ul>
      {!project ? <p role="status" className="project-list-empty">{unavailable ? "Projekt nicht verfügbar." : "Projekt wird geladen …"}</p>
        : !project.items.length ? <p className="project-list-empty">Keine Projektelemente.</p>
          : !rows.length && <p className="project-list-empty">Keine Treffer.</p>}
    </div>
    {selectedItem && <div className="project-item-preview">
      <div className="project-preview-summary">
        <ProjectThumbnail item={selectedItem} />
        <div className="project-preview-details">
          <strong>{selectedItem.name}</strong>
          <span>{PROJECT_ITEM_TYPE_LABELS[selectedItem.type] ?? selectedItem.type}{selectedItem.size ? ` · ${selectedItem.size.join(" × ")}` : ""}{selectedItem.frameRate ? ` · ${Number(selectedItem.frameRate.toFixed(2))} fps` : ""}</span>
        </div>
      </div>
      {(showUsage || selectedRow.folderPath != null || selectedItem.type === "Composition") && <div className="project-preview-actions">
        {selectedRow.folderPath != null && <Button variant="ghost" size="sm" onClick={reveal}><FolderTree aria-hidden="true" />Im Projekt zeigen</Button>}
        {showUsage && <ProjectUsageMenu key={selectedItem.id} itemId={selectedItem.id} index={index} generation={props.generation ?? 0} revision={props.revision ?? 0} busy={busy} execute={execute} />}
        {selectedItem.type === "Composition" && <CompositionVariant root={selectedItem.id} name={selectedItem.name} generation={props.generation ?? 0} revision={props.revision ?? 0} busy={busy} execute={execute} />}
      </div>}
    </div>}
    {selectedItem && selectedItem.type !== "Folder" && <SourceColorContext item={selectedItem} generation={props.generation ?? 0} revision={props.revision ?? 0}/>}
    <footer className="studio-panel-bar project-workspace-footer">
      <Button size="sm" variant="ghost" disabled={busy} onClick={() => { void execute("file.import"); }}>Importieren …</Button>
      <CanvaImport execute={execute} busy={busy} />
      <span className="studio-panel-bar-spacer" />
      {onCreate && <Button size="sm" variant="secondary" disabled={busy} onClick={onCreate}><Plus size={13} aria-hidden="true" />Komposition</Button>}
    </footer>
  </section>;
}
