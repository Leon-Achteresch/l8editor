import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { CompositionVariant } from "./variants/CompositionVariant";
import { TextReplaceLauncher } from "./text-replace/TextReplaceLauncher";
import { SourceColorContext } from "./color-context/SourceColorContext";
import { CanvaImport } from "@/features/canva/CanvaImport";
import { useProjectSearch } from "./hooks/use-project-search";
import { useProjectCompositions } from "./hooks/use-project-compositions";
import { Input } from "@/components/ui/input";
import { memo, useMemo } from "react";
import { useSearchResultNavigation } from "../hooks/use-search-result-navigation";
import { FolderTree, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProjectThumbnail } from "./ProjectThumbnail";
import { ProjectUsageMenu } from "./usage/ProjectUsageMenu";
import { ProjectProxyMenu } from "./proxy/ProjectProxyMenu";
import { hasProxyActions } from "./proxy/lib/project-proxy";
import { ProjectItemEntry } from "./ProjectItemEntry";
import { useProjectItemBrowser } from "./hooks/use-project-item-browser";
import { useProjectListWindow } from "./hooks/use-project-list-window";
import type { VirtualItem } from "@tanstack/react-virtual";
import { projectItemName } from "./lib/project-item-name";
import { PROJECT_ITEM_TYPE_LABELS } from "./lib/project-item-labels";
import type { ProjectItemRow, ProjectWorkspaceProps } from "./types/project-workspace";

export const ProjectWorkspace = memo(function ProjectWorkspace(props: ProjectWorkspaceProps) {
  const { project, busy, unavailable, execute, onCreate } = props;
  const items = project?.items;
  const compositions = useProjectCompositions(items);
  const textComps = useMemo(() => compositions.map(({ id, name }) => ({ id, name })), [compositions]);
  const { index, search, setSearch, rows, selectedIndex, selectedRow, selectedButton, select, setSelected, expanded, reveal, requestRowFocus, navigateFolder } = useProjectItemBrowser(items);
  const { windowed, viewport, virtualizer } = useProjectListWindow(rows, selectedIndex);
  const { searchInput, results, resultsId, navigate } = useSearchResultNavigation(rows, "button", row => setSelected(row.item.id), windowed ? requestRowFocus : undefined);
  useProjectSearch(searchInput);
  const selectedItem = selectedRow?.item;
  const showUsage = selectedItem && selectedItem.type !== "Folder" && selectedItem.usageCount !== 0;
  function entry(row: ProjectItemRow, slot?: VirtualItem) {
    const selected = selectedItem?.id === row.item.id;
    return <ProjectItemEntry key={row.item.id} row={row} expanded={expanded.has(row.item.id)} selected={selected}
      virtual={slot && { index: slot.index, offset: slot.start, count: rows.length, measure: virtualizer.measureElement }}
      buttonRef={selected ? selectedButton : undefined} onSelect={() => select(row.item)} onFolderKey={navigateFolder}
      onOpen={!busy && row.item.type === "Composition" ? () => { void execute("comp.open", { comp: row.item.id }); } : undefined} />;
  }
  return <section className="project-workspace project-panel" aria-label="Projekt und Medien">
    <div className="project-workspace-scroll">
      <div className="project-workspace-content">
        <label className="project-search"><Search size={13} aria-hidden="true" /><Input ref={searchInput} type="search" aria-controls={resultsId} aria-keyshortcuts="ArrowDown ArrowUp" onKeyDown={navigate} aria-label="Projekt durchsuchen" placeholder="Projekt durchsuchen" value={search} onChange={event => {
          if (viewport.current) viewport.current.scrollTop = 0;
          setSearch(event.target.value);
        }} /></label>
        {project && <TextReplaceLauncher comps={textComps} generation={props.generation ?? 0} revision={props.revision ?? 0} busy={busy} execute={execute} />}
        <div className="project-list-viewport" ref={viewport}>
          <ul className="project-item-list" id={resultsId} ref={results} aria-label="Projektelemente" onKeyDown={navigate}
            data-windowed={windowed || undefined} style={windowed ? { height: virtualizer.getTotalSize() } : undefined}>
            {windowed ? virtualizer.getVirtualItems().map(slot => entry(rows[slot.index], slot)) : rows.map(row => entry(row))}
          </ul>
          {!project ? <p role="status" className="project-list-empty">{unavailable ? "Projekt nicht verfügbar." : "Projekt wird geladen …"}</p>
            : !project.items.length ? <p className="project-list-empty">Keine Projektelemente.</p>
              : !rows.length && <p className="project-list-empty">Keine Treffer.</p>}
        </div>
      </div>
      {selectedItem && <div className="project-item-preview">
        <div className="project-preview-summary">
          <ProjectThumbnail item={selectedItem} />
          <div className="project-preview-details">
            <strong>{projectItemName(selectedItem)}</strong>
            <span>{PROJECT_ITEM_TYPE_LABELS[selectedItem.type] ?? selectedItem.type}{selectedItem.size ? ` · ${selectedItem.size.join(" × ")}` : ""}{selectedItem.frameRate ? ` · ${Number(selectedItem.frameRate.toFixed(2))} fps` : ""}</span>
          </div>
        </div>
        {(showUsage || selectedRow.folderPath != null || selectedItem.type === "Composition" || hasProxyActions(selectedItem)) && <div className="project-preview-actions">
          {selectedRow.folderPath != null && <Button variant="ghost" size="sm" onClick={reveal}><FolderTree aria-hidden="true" />Im Projekt zeigen</Button>}
          {showUsage && <ProjectUsageMenu key={`usage-${selectedItem.id}`} itemId={selectedItem.id} index={index} generation={props.generation ?? 0} revision={props.revision ?? 0} busy={busy} execute={execute} />}
          {hasProxyActions(selectedItem) && <ProjectProxyMenu key={`proxy-${selectedItem.id}`} item={selectedItem} busy={busy} execute={execute} />}
          {selectedItem.type === "Composition" && <CompositionVariant root={selectedItem.id} name={selectedItem.name} generation={props.generation ?? 0} revision={props.revision ?? 0} busy={busy} execute={execute} />}
        </div>}
      </div>}
      {selectedItem && selectedItem.type !== "Folder" && <SourceColorContext item={selectedItem} generation={props.generation ?? 0} revision={props.revision ?? 0}/>}
    </div>
    <footer className="studio-panel-bar project-workspace-footer">
      <Button size="sm" variant="ghost" {...guideAnchor("media.import")} disabled={busy} onClick={() => { void execute("file.import"); }}>Importieren …</Button>
      <CanvaImport execute={execute} busy={busy} />
      <span className="studio-panel-bar-spacer" />
      {onCreate && <Button size="sm" variant="secondary" disabled={busy} onClick={onCreate}><Plus size={13} aria-hidden="true" />Komposition</Button>}
    </footer>
  </section>;
});
