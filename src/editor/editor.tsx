import { useState } from "react";
import { CommandPanel } from "./command-panel";
import { useEditor } from "./hooks/use-editor";
import "./editor.css";
import { BrandLogo } from "../brand/BrandLogo";
import "../brand/editor-theme.css";

export function Editor() {
  const { snapshot, commands, frame, busy, error, result, execute } = useEditor();
  const [path, setPath] = useState("");
  const [text, setText] = useState("Motion starts here.");
  const [time, setTime] = useState(0);
  const comp = snapshot?.comp;
  const active = Boolean(comp);
  const action = (id: string, params: Record<string, unknown> = {}) => { void execute(id, params); };
  return <div className="editor" aria-busy={busy}>
    <header className="editor-toolbar"><div><BrandLogo /></div>
      <button disabled={busy} onClick={() => action("comp.new", { name: "Composition", width: 1280, height: 720, frameRate: 30, duration: 5 })}>+ Komposition</button>
      <button disabled={busy} onClick={() => action("file.openDemoProject")}>Demo öffnen</button>
      <button disabled={busy || !commands.find((c) => c.id === "edit.undo")?.enabled} onClick={() => action("edit.undo")}>Undo</button>
      <button disabled={busy || !commands.find((c) => c.id === "edit.redo")?.enabled} onClick={() => action("edit.redo")}>Redo</button>
      <span className="engine-status">{busy ? "Engine arbeitet …" : snapshot ? "L8 Engine · verbunden" : "Desktop-Engine erforderlich"}</span>
    </header>
    {error && <div role="alert" className="editor-error">{error}</div>}
    <div className="editor-workspace">
      <aside className="project-panel"><h2>Projekt {snapshot?.project.dirty ? "•" : ""}</h2>
        <label>Dateipfad<input aria-label="Dateipfad" value={path} placeholder="/…/projekt.ecproj" onChange={(event) => setPath(event.target.value)} /></label>
        <div className="button-row"><button disabled={busy || !path.trim()} onClick={() => action("file.open", { path })}>Öffnen</button><button disabled={busy || (!path.trim() && !snapshot?.project.path)} onClick={() => action("file.save", path.trim() ? { path } : {})}>Speichern</button></div>
        <button disabled={busy || !path.trim()} onClick={() => action("file.import", { paths: [path], addToComp: active })}>Medium importieren</button>
        <p className="muted">{snapshot?.project.path || "Ungespeichertes Projekt"}</p>
        <ul className="asset-list">{snapshot?.project.items.map((item) => <li key={item.id}><button disabled={busy || item.type !== "Composition"} onClick={() => action("comp.open", { comp: item.id })}><small>{item.type}</small>{item.name}</button></li>)}</ul>
        <h2>Ebenen hinzufügen</h2>
        <input aria-label="Neuer Text" value={text} onChange={(event) => setText(event.target.value)} />
        <div className="creation-buttons">{[["Text", "layer.newText"], ["Farbfläche", "layer.newSolid"], ["Form", "layer.newShape"], ["Null", "layer.newNull"], ["Kamera", "layer.newCamera"], ["Licht", "layer.newLight"]].map(([label, id]) => <button key={id} disabled={busy || !active} onClick={() => action(id, id === "layer.newText" ? { text, size: 80, position: [640, 360] } : id === "layer.newSolid" ? { color: "#7065ee" } : {})}>{label}</button>)}</div>
        <h2>Export</h2><p className="muted">Ausgabepfad oben eingeben, z. B. /…/clip.mp4.</p>
        <button disabled={busy || !active || !path.trim()} onClick={async () => {
          if (await execute("renderQueue.add", { output: path })) await execute("renderQueue.render", { wait: true });
        }}>Komposition exportieren</button>
      </aside>
      <section className="composition-panel"><h2>{comp?.name || "Kompositionsvorschau"}<span>{comp ? `${comp.width} × ${comp.height} · ${comp.frameRate} fps` : ""}</span></h2>
        <div className="viewer">{frame ? <img src={frame} alt="Von L8 Engine gerenderte Komposition" /> : <div className="empty-view"><strong>Dein nächstes bewegtes Bild.</strong><p>Erstelle eine Komposition oder öffne das Demo-Projekt.</p></div>}</div>
        <div className="transport"><button disabled={busy || !active} onClick={() => action("time.previousFrame")}>− Frame</button><output>{(snapshot?.project.time || 0).toFixed(3)} s</output><button disabled={busy || !active} onClick={() => action("time.nextFrame")}>+ Frame</button><span>CPU-Vorschau · bis 960 px</span></div>
        <section className="timeline"><h2>Timeline<span>{comp?.duration || 0} Sekunden</span></h2>
          <label>Zeitposition<input aria-label="Zeitposition" type="range" min={0} max={Math.max(0, (comp?.duration || 0) - 1 / (comp?.frameRate || 30))} step={1 / (comp?.frameRate || 30)} disabled={busy || !active} value={time} onChange={(event) => setTime(Number(event.target.value))} /></label>
          <button disabled={busy || !active} onClick={() => action("time.set", { time })}>Zu {time.toFixed(3)} s springen</button>
          <div className="timeline-layers">{comp?.layers.map((layer) => <button key={layer.id} aria-pressed={snapshot?.project.selectedLayers.includes(layer.id)} disabled={busy} onClick={() => action("layer.select", { layers: [layer.id] })}><span>{layer.type}</span><strong>{layer.name}</strong><div className="track"><i style={{ left: `${100 * layer.in / comp.duration}%`, width: `${100 * (layer.out - layer.in) / comp.duration}%` }} /></div></button>)}</div>
        </section>
      </section>
      <aside className="inspector"><CommandPanel commands={commands} busy={busy} execute={execute} /><details><summary>Letzte Engine-Antwort</summary><pre>{JSON.stringify(result, null, 2)}</pre></details>
        <button disabled={busy || !snapshot?.project.selectedLayers.length} onClick={() => action("layer.tree")}>Eigenschaften abfragen</button>
        <p className="muted">Keyframes, Masken, Effekte, Expressions und 3D über den Befehlskatalog bearbeiten. KI und Three.js sind noch nicht angebunden.</p>
      </aside>
    </div>
    <footer>Engine: L8 Engine · MIT / Apache-2.0 · React / Tauri Oberfläche: L8</footer>
  </div>;
}
