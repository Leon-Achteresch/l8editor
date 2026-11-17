import { useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mockIPC } from "@tauri-apps/api/mocks";
import { z } from "zod";
import { CompositionViewer } from "../../src/editor/viewer/CompositionViewer";
import { Button } from "../../src/components/ui/button";
import { MotionProvider } from "../../src/providers/motion-provider";
import { guideDocumentSchema, guideProfileSchema } from "../../src/editor/viewer/guides/lib/guide-profiles";
import fixture from "../../src/editor/viewer/guides/test/guide-profile.json";
import "../../src/App.css";
import "../../src/editor/workspace.css";

const source = guideDocumentSchema.parse(fixture.document);
const documents = new Map([[1, source], [2, { ...source, guides: [{ vertical: false, position: 1780, percent: false }] }]]);
let nativeRevision = 12;
let active = 1;
Object.defineProperty(globalThis, "isTauri", { value: true, configurable: true });
mockIPC((command, args) => {
  if (command !== "l8engine_call") throw new Error("Unbekannter synthetischer Aufruf.");
  const call = z.object({ command: z.literal("view.guideProfile"), params: z.object({ comp: z.number(), profile: guideProfileSchema.optional() }) }).parse(args);
  if (call.params.comp !== active) throw new Error("Komposition ist nicht mehr aktiv.");
  const document = call.params.profile?.document ?? documents.get(active);
  if (!document) throw new Error("Synthetische Komposition fehlt.");
  return { comp: active, revision: nativeRevision, document };
});
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
function GuideProfilesFixture() {
  const [generation, setGeneration] = useState(1);
  const [revision, setRevision] = useState(nativeRevision);
  const document = documents.get(active);
  if (!document) throw new Error("Testdokument fehlt.");
  const comp = { id: active, name: active === 1 ? "Team-Vorlage" : "Lieferung", width: 1080, height: 1920, frameRate: 25, duration: 5, layers: [], guides: document.guides };
  return <main className="editor studio-editor" style={{ padding: 16, minWidth: 0 }}>
    <h1>l8editor · Schutzbereichsprofile</h1><p>Synthetische Guide-/IPC-Daten · keine Plattformfreigabe</p>
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBlock: 12 }}>
      <Button variant="secondary" size="sm" onClick={() => { active = active === 1 ? 2 : 1; nativeRevision++; setRevision(nativeRevision); }}>Komposition wechseln</Button>
      <Button variant="ghost" size="sm" onClick={() => { active = 1; nativeRevision++; setGeneration(value => value + 1); setRevision(nativeRevision); }}>Projekt wechseln</Button>
      <output aria-label="Guide-Anzahl">{document.guides.length} Guides in {comp.name}</output>
    </div>
    <section className="composition-panel studio-panel" aria-label="Kompositionsvorschau" style={{ height: 650, minWidth: 0 }}>
      <CompositionViewer key={`${generation}:${active}`} comp={comp} generation={generation} revision={revision} frame={null} busy={false} onCreate={() => {}} onDemo={() => {}}
        execute={async (command, params) => {
          if (command !== "view.applyGuideProfile") throw new Error("Nur synthetische Profilanwendung verfügbar.");
          const request = z.object({ comp: z.number(), expectedRevision: z.number(), confirmAppend: z.literal(true), profile: guideProfileSchema }).parse(params);
          if (request.comp !== active || request.expectedRevision !== nativeRevision) throw new Error("Veraltetes Ziel.");
          documents.set(active, { ...document, guides: [...document.guides, ...request.profile.document.guides] });
          nativeRevision++; setRevision(nativeRevision); return true;
        }} />
    </section>
  </main>;
}
const root = document.getElementById("root"); if (!root) throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><QueryClientProvider client={client}><GuideProfilesFixture /></QueryClientProvider></MotionProvider>);
