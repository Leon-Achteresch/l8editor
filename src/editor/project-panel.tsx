import { Input } from "@/components/ui/input";
import { useState } from "react";
import { Camera, Crosshair, File, FolderOpen, Layers3, Lightbulb, Plus, Shapes, Square, Type, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import type { ProjectPanelProps } from "./types/project-panel";

const LAYER_TYPES = [
  { label: "Text", command: "layer.newText", icon: Type },
  { label: "Farbfläche", command: "layer.newSolid", icon: Square },
  { label: "Form", command: "layer.newShape", icon: Shapes },
  { label: "Null", command: "layer.newNull", icon: Crosshair },
  { label: "Kamera", command: "layer.newCamera", icon: Camera },
  { label: "Licht", command: "layer.newLight", icon: Lightbulb },
] as const;

export function ProjectPanel({ project, active, busy, execute }: ProjectPanelProps) {
  const [search, setSearch] = useState("");
  const items = project?.items.filter((item) => item.name.toLocaleLowerCase().includes(search.toLocaleLowerCase().trim())) ?? [];
  const [path, setPath] = useState("");
  const [text, setText] = useState("Motion starts here.");
  const [outputPath, setOutputPath] = useState("");
  return <aside className="project-panel">
    <div className="panel-heading"><h2>Projekt</h2><span className="panel-count">{project?.items.length ?? 0}</span></div>
    <Input data-studio-control="field" type="search" aria-label="Projekt durchsuchen" placeholder="Projekt durchsuchen …" value={search} onChange={(event) => setSearch(event.target.value)} />
    {search && !items.length && <p className="project-search-empty">Keine Treffer.</p>}
    <ul className="asset-list">{items.map((item) => <li key={item.id}>
      <Button variant="ghost" data-item-type={item.type} disabled={busy || item.type !== "Composition"} onClick={() => { void execute("comp.open", { comp: item.id }); }}>
        {item.type === "Composition" ? <Layers3 size={16} aria-hidden="true" /> : <File size={16} aria-hidden="true" />}
        <span>{item.name}<small>{item.type}</small></span>
      </Button>
    </li>)}</ul>
    {!project?.items.length && <div className="project-empty"><FolderOpen size={24} strokeWidth={1.25} aria-hidden="true" /><p>Platz für deine Medien.</p><span>Komposition erstellen oder Datei importieren.</span></div>}
    <MotionDisclosure title="Dateien öffnen & speichern" defaultOpen>
      <label className="studio-field-label">Dateipfad<Input data-studio-control="field" aria-label="Dateipfad" value={path} placeholder="/…/projekt.ecproj" onChange={(event) => setPath(event.target.value)} /></label>
      <div className="button-row"><Button variant="secondary" size="sm" disabled={busy || !path.trim()} onClick={() => { void execute("file.open", { path }); }}>Öffnen</Button><Button variant="secondary" size="sm" disabled={busy || (!path.trim() && !project?.path)} onClick={() => { void execute("file.save", path.trim() ? { path } : {}); }}>Speichern</Button></div>
      <Button variant="secondary" className="full-width" size="sm" disabled={busy || !path.trim()} onClick={() => { void execute("file.import", { paths: [path], addToComp: active }); }}><Upload size={13} aria-hidden="true" />Medium importieren</Button>
    </MotionDisclosure>
    <section className="layer-creation"><h2><Plus size={13} aria-hidden="true" />Ebene hinzufügen</h2>
      <Input data-studio-control="field" aria-label="Neuer Text" value={text} onChange={(event) => setText(event.target.value)} />
      <div className="creation-buttons">{LAYER_TYPES.map(({ label, command, icon: Icon }) => <Button variant="secondary" size="sm" key={command} disabled={busy || !active} onClick={() => { void execute(command, command === "layer.newText" ? { text } : command === "layer.newSolid" ? { color: "#7065ee" } : {}); }}><Icon size={16} strokeWidth={1.75} aria-hidden="true" />{label}</Button>)}</div>
    </section>
    <section className="export-panel"><h2>Ausgabe</h2>
      <label className="studio-field-label">Ausgabepfad<Input data-studio-control="field" aria-label="Ausgabepfad" value={outputPath} placeholder="/…/film.mp4" onChange={(event) => setOutputPath(event.target.value)} /></label>
      <Button variant="secondary" className="full-width" disabled={busy || !active || !outputPath.trim()} onClick={async () => {
        if (await execute("renderQueue.add", { output: outputPath })) await execute("renderQueue.render", { wait: true });
      }}>Komposition exportieren</Button>
    </section>
  </aside>;
}
