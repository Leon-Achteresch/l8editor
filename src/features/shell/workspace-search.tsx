import { useEffect, useRef, useState } from "react";
import type { WorkspaceSearchProps } from "./types/workspace-search";
import { focusWorkspaceSection, WORKSPACE_SECTIONS } from "./lib/workspace-navigation";

export function WorkspaceSearch({ onClose }: WorkspaceSearchProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const matches = WORKSPACE_SECTIONS.filter((section) => section.label.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className="workspace-search" aria-label="Arbeitsbereich durchsuchen" onCancel={onClose}>
    <div className="workspace-search-close"><button type="button" aria-label="Suche schließen" onClick={onClose}>Schließen</button></div>
    <input autoFocus aria-label="Arbeitsbereich durchsuchen" placeholder="Projekt, Komposition, Timeline …" value={query} onChange={(event) => setQuery(event.target.value)} />
    <nav aria-label="Suchergebnisse">{matches.map((section) => <button key={section.selector} onClick={() => {
      ref.current?.close();
      onClose();
      focusWorkspaceSection(section.selector);
    }}>{section.label}</button>)}</nav>
    {!matches.length && <p role="status">Keine passenden Bereiche gefunden.</p>}
  </dialog>;
}
