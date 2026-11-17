import { useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mockIPC } from "@tauri-apps/api/mocks";
import { z } from "zod";
import { ProjectWorkspace } from "../../src/editor/project/ProjectWorkspace";
import { Button } from "../../src/components/ui/button";
import { MotionProvider } from "../../src/providers/motion-provider";
import { SharedTooltipProvider } from "../../src/components/interaction/SharedTooltipProvider";
import "../../src/App.css";
import "../../src/editor/workspace.css";

let revision = 12;
const tree = { root: 1, nodes: [
  { id: 1, name: "Sommer · Master", children: [2, 4] },
  { id: 2, name: "Titel", children: [3, 4] },
  { id: 3, name: "Text 🌿", children: [] },
  { id: 4, name: "Geteilter Hintergrund", children: [] },
] };
Object.defineProperty(globalThis, "isTauri", { value: true, configurable: true });
mockIPC((command, args) => {
  if (command !== "l8engine_call") throw new Error("Nur synthetische Variantenabfrage verfügbar.");
  if (args?.command === "project.thumbnail") return null;
  z.object({ command: z.literal("project.variantTree"), params: z.object({ root: z.literal(1) }).strict() }).parse(args);
  return { ...tree, revision };
});

function CompositionVariantFixture() {
  const [generation, setGeneration] = useState(1);
  const [displayRevision, setDisplayRevision] = useState(revision);
  const [copies, setCopies] = useState<number[]>([]);
  return <main className="editor studio-editor" style={{ padding: 16, minWidth: 0 }}>
    <h1>l8editor · Varianten</h1><p>Synthetische Bridge · keine native Desktop-Abnahme</p>
    <Button size="sm" variant="ghost" onClick={() => { revision++; setDisplayRevision(revision); setGeneration(value => value + 1); setCopies([]); }}>Projekt wechseln</Button>
    <output aria-label="Erstellte Kopien">{copies.length} Kopien</output>
    <section style={{ width: 360, maxWidth: "100%", height: 360, minWidth: 0, marginTop: 16 }}>
      <ProjectWorkspace active project={{ path: null, dirty: false, time: 0, selectedLayers: [], items: [
        { id: 1, name: "Sommer · Master", type: "Composition", size: [1920, 1080], frameRate: 25 },
      ] }} generation={generation} revision={displayRevision} busy={false} execute={async (command, params) => {
        if (command !== "project.duplicate") throw new Error("Nur synthetisches Duplizieren verfügbar.");
        const request = z.object({ variant: z.object({ root: z.literal(1), subcomps: z.array(z.number()), expectedRevision: z.number(), confirm: z.literal(true) }).strict() }).strict().parse(params);
        if (request.variant.expectedRevision !== revision) throw new Error("Auswahl veraltet.");
        setCopies([1, ...request.variant.subcomps]); revision++; setDisplayRevision(revision); return true;
      }} />
    </section>
  </main>;
}
const root = document.getElementById("root"); if (!root) throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<QueryClientProvider client={new QueryClient()}><MotionProvider><SharedTooltipProvider><CompositionVariantFixture /></SharedTooltipProvider></MotionProvider></QueryClientProvider>);
