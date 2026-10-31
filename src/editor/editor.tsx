import { MotionInput } from "@/components/interaction/MotionInput";
import { AnimatePresence, m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { MotionButton } from "@/components/interaction/MotionButton";
import { useState } from "react";
import { LegalNotices } from "./legal-notices";
import { EffectsPanel } from "./effects-panel";
import { PropertyPanel } from "./property-panel";
import { Timeline } from "./timeline";
import { CommandPanel } from "./command-panel";
import { useEditor } from "./hooks/use-editor";
import "./editor.css";
import { BrandLogo } from "../brand/BrandLogo";
import "../brand/editor-theme.css";

export function Editor() {
  const { reveal } = useMotionFeedback();
  const { snapshot, commands, frame, busy, error, result, execute } = useEditor();
  const [path, setPath] = useState("");
  const [text, setText] = useState("Motion starts here.");
  const comp = snapshot?.comp;
  const active = Boolean(comp);
  const selectedLayer = comp?.layers.find((layer) => layer.id === snapshot?.project.selectedLayers[0]);
  const propertyContext = comp && selectedLayer && snapshot ? {
    comp: comp.id, layer: selectedLayer.id, time: snapshot.project.time, frameRate: comp.frameRate,
    duration: comp.duration, start: selectedLayer.start, stretch: selectedLayer.stretch, busy, execute,
  } : null;
  const action = (id: string, params: Record<string, unknown> = {}) => { void execute(id, params); };
  return <div className="editor" aria-busy={busy}>
    <m.header {...reveal} className="editor-toolbar"><div><BrandLogo /></div>
      <MotionButton disabled={busy} onClick={() => action("comp.new", { name: "Composition", width: 1280, height: 720, frameRate: 30, duration: 5 })}>+ Komposition</MotionButton>
      <MotionButton disabled={busy} onClick={() => action("file.openDemoProject")}>Demo öffnen</MotionButton>
      <MotionButton disabled={busy || !commands.find((c) => c.id === "edit.undo")?.enabled} onClick={() => action("edit.undo")}>Undo</MotionButton>
      <MotionButton disabled={busy || !commands.find((c) => c.id === "edit.redo")?.enabled} onClick={() => action("edit.redo")}>Redo</MotionButton>
      <span className="engine-status">{busy ? "Engine arbeitet …" : snapshot ? "L8 Engine · verbunden" : "Desktop-Engine erforderlich"}</span>
    </m.header>
    <AnimatePresence initial={false}>{error && <m.div {...reveal} key="engine-error" role="alert" className="editor-error">{error}</m.div>}</AnimatePresence>
    <div className="editor-workspace">
      <m.aside {...reveal} className="project-panel"><h2>Projekt {snapshot?.project.dirty ? "•" : ""}</h2>
        <label>Dateipfad<MotionInput aria-label="Dateipfad" value={path} placeholder="/…/projekt.ecproj" onChange={(event) => setPath(event.target.value)} /></label>
        <div className="button-row"><MotionButton disabled={busy || !path.trim()} onClick={() => action("file.open", { path })}>Öffnen</MotionButton><MotionButton disabled={busy || (!path.trim() && !snapshot?.project.path)} onClick={() => action("file.save", path.trim() ? { path } : {})}>Speichern</MotionButton></div>
        <MotionButton disabled={busy || !path.trim()} onClick={() => action("file.import", { paths: [path], addToComp: active })}>Medium importieren</MotionButton>
        <p className="muted">{snapshot?.project.path || "Ungespeichertes Projekt"}</p>
        <ul className="asset-list">{snapshot?.project.items.map((item) => <li key={item.id}><MotionButton disabled={busy || item.type !== "Composition"} onClick={() => action("comp.open", { comp: item.id })}><small>{item.type}</small>{item.name}</MotionButton></li>)}</ul>
        <h2>Ebenen hinzufügen</h2>
        <MotionInput aria-label="Neuer Text" value={text} onChange={(event) => setText(event.target.value)} />
        <div className="creation-buttons">{[["Text", "layer.newText"], ["Farbfläche", "layer.newSolid"], ["Form", "layer.newShape"], ["Null", "layer.newNull"], ["Kamera", "layer.newCamera"], ["Licht", "layer.newLight"]].map(([label, id]) => <MotionButton key={id} disabled={busy || !active} onClick={() => action(id, id === "layer.newText" ? { text, size: 80, position: [640, 360] } : id === "layer.newSolid" ? { color: "#7065ee" } : {})}>{label}</MotionButton>)}</div>
        <h2>Export</h2><p className="muted">Ausgabepfad oben eingeben, z. B. /…/clip.mp4.</p>
        <MotionButton disabled={busy || !active || !path.trim()} onClick={async () => {
          if (await execute("renderQueue.add", { output: path })) await execute("renderQueue.render", { wait: true });
        }}>Komposition exportieren</MotionButton>
      </m.aside>
      <section className="composition-panel"><h2>{comp?.name || "Kompositionsvorschau"}<span>{comp ? `${comp.width} × ${comp.height} · ${comp.frameRate} fps` : ""}</span></h2>
        <div className="viewer">{frame ? <img src={frame} alt="Von L8 Engine gerenderte Komposition" /> : <m.div {...reveal} className="empty-view"><BrandLogo compact /><strong>Dein nächstes bewegtes Bild.</strong><p>Erstelle eine Komposition oder öffne das Demo-Projekt.</p></m.div>}</div>
        <div className="transport"><MotionButton disabled={busy || !active} onClick={() => action("time.previousFrame")}>− Frame</MotionButton><output>{(snapshot?.project.time || 0).toFixed(3)} s</output><MotionButton disabled={busy || !active} onClick={() => action("time.nextFrame")}>+ Frame</MotionButton><span>CPU-Vorschau · bis 960 px</span></div>
        <Timeline key={comp?.id ?? "empty"} comp={comp ?? null} time={snapshot?.project.time ?? 0} selectedLayers={snapshot?.project.selectedLayers ?? []} busy={busy} execute={execute} />
      </section>
      <m.aside {...reveal} className="inspector"><PropertyPanel tree={snapshot?.layer?.properties ?? null} context={propertyContext} name={selectedLayer?.name} />
        <EffectsPanel context={propertyContext} />
        <MotionDisclosure className="advanced-commands" title="Erweiterte Engine-Befehle"><CommandPanel commands={commands} busy={busy} execute={execute} /></MotionDisclosure><MotionDisclosure title="Letzte Engine-Antwort"><pre>{JSON.stringify(result, null, 2)}</pre></MotionDisclosure>
        <p className="muted">Weitere Masken-, Effekt- und 3D-Werkzeuge stehen über die erweiterten Befehle bereit. KI und Three.js sind noch nicht angebunden.</p>
      </m.aside>
    </div>
    <footer><span>L8 Editor · Rust / React / Tauri</span><LegalNotices /></footer>
  </div>;
}
