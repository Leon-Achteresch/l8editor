import { useState } from "react";
import { File, FolderOpen, Layers3, Plus, Upload } from "lucide-react";
import { MotionInput } from "@/components/interaction/MotionInput";
import { MotionButton } from "@/components/interaction/MotionButton";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import type { ProjectPanelProps } from "./types/project-panel";

export function ProjectPanel({ project, active, busy, execute }: ProjectPanelProps) {
  const [search, setSearch] = useState("");
  const items = project?.items.filter((item) => item.name.toLocaleLowerCase().includes(search.toLocaleLowerCase().trim())) ?? [];
  const [path, setPath] = useState("");
  const [text, setText] = useState("Motion starts here.");
  const [outputPath, setOutputPath] = useState("");
  return <aside className="project-panel">
    <div className="panel-heading"><h2>Projekt</h2><span className="panel-count">{project?.items.length ?? 0}</span></div>
    <MotionInput type="search" aria-label="Projekt durchsuchen" placeholder="Projekt durchsuchen …" value={search} onChange={(event) => setSearch(event.target.value)} />
    {search && !items.length && <p className="project-search-empty">Keine Treffer.</p>}
    <ul className="asset-list">{items.map((item) => <li key={item.id}>
      <MotionButton variant="ghost" disabled={busy || item.type !== "Composition"} onClick={() => { void execute("comp.open", { comp: item.id }); }}>
        {item.type === "Composition" ? <Layers3 size={16} aria-hidden="true" /> : <File size={16} aria-hidden="true" />}
        <span>{item.name}<small>{item.type}</small></span>
      </MotionButton>
    </li>)}</ul>
    {!project?.items.length && <div className="project-empty"><FolderOpen size={24} strokeWidth={1.25} aria-hidden="true" /><p>Platz für deine Medien.</p><span>Komposition erstellen oder Datei importieren.</span></div>}
    <MotionDisclosure title="Dateien öffnen & speichern" defaultOpen>
      <label className="studio-field-label">Dateipfad<MotionInput aria-label="Dateipfad" value={path} placeholder="/…/projekt.ecproj" onChange={(event) => setPath(event.target.value)} /></label>
      <div className="button-row"><MotionButton size="small" disabled={busy || !path.trim()} onClick={() => { void execute("file.open", { path }); }}>Öffnen</MotionButton><MotionButton size="small" disabled={busy || (!path.trim() && !project?.path)} onClick={() => { void execute("file.save", path.trim() ? { path } : {}); }}>Speichern</MotionButton></div>
      <MotionButton className="full-width" size="small" disabled={busy || !path.trim()} onClick={() => { void execute("file.import", { paths: [path], addToComp: active }); }}><Upload size={13} aria-hidden="true" />Medium importieren</MotionButton>
    </MotionDisclosure>
    <section className="layer-creation"><h2><Plus size={13} aria-hidden="true" />Ebene hinzufügen</h2>
      <MotionInput aria-label="Neuer Text" value={text} onChange={(event) => setText(event.target.value)} />
      <div className="creation-buttons">{[["Text", "layer.newText"], ["Farbfläche", "layer.newSolid"], ["Form", "layer.newShape"], ["Null", "layer.newNull"], ["Kamera", "layer.newCamera"], ["Licht", "layer.newLight"]].map(([label, id]) => <MotionButton size="small" key={id} disabled={busy || !active} onClick={() => { void execute(id, id === "layer.newText" ? { text, size: 80 } : id === "layer.newSolid" ? { color: "#7065ee" } : {}); }}>{label}</MotionButton>)}</div>
    </section>
    <section className="export-panel"><h2>Ausgabe</h2>
      <label className="studio-field-label">Ausgabepfad<MotionInput aria-label="Ausgabepfad" value={outputPath} placeholder="/…/film.mp4" onChange={(event) => setOutputPath(event.target.value)} /></label>
      <MotionButton className="full-width" disabled={busy || !active || !outputPath.trim()} onClick={async () => {
        if (await execute("renderQueue.add", { output: outputPath })) await execute("renderQueue.render", { wait: true });
      }}>Komposition exportieren</MotionButton>
    </section>
  </aside>;
}
