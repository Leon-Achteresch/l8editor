import { useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mockIPC } from "@tauri-apps/api/mocks";
import { z } from "zod";
import { Inspector } from "../../src/editor/inspector/Inspector";
import { Button } from "../../src/components/ui/button";
import { MotionProvider } from "../../src/providers/motion-provider";
import { SharedTooltipProvider } from "../../src/components/interaction/SharedTooltipProvider";
import { fontFamilyPlanSchema } from "../../src/editor/inspector/font-family/lib/font-family";
import fixture from "../../src/editor/inspector/font-family/test/font-family-plan.json";
import sourceDocument from "../../src/editor/inspector/font-family/test/text-document.json";
import type { PropertyContext, PropertyGroup } from "../../src/editor/inspector/types/properties";
import "../../src/App.css";
import "../../src/editor/workspace.css";

let revision = 14;
let family = "Inter";
Object.defineProperty(globalThis, "isTauri", { value: true, configurable: true });
mockIPC((command, args) => {
  if (command !== "l8engine_call") throw new Error("Unbekannte synthetische Abfrage.");
  const call = z.object({ command: z.literal("text.fontFamilyPlan"), params: z.object({ comp: z.literal(1), layer: z.literal(2), prop: z.literal(12) }) }).parse(args);
  return { ...fixture, ...call.params, revision, sources: family === "Inter" ? fixture.sources : [{ id: 0, family, style: "Regular", records: 12 }] };
});
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
function FontFamilyFixture() {
  const [generation, setGeneration] = useState(1);
  const [displayRevision, setDisplayRevision] = useState(revision);
  const document = family === "Inter" ? sourceDocument : { ...sourceDocument, font: family, style: "Regular", runs: sourceDocument.runs.map(run => ({ ...run, style: { ...run.style, font: family, style: "Regular" } })) };
  const context: PropertyContext = { projectGeneration: generation, revision: displayRevision, comp: 1, layer: 2, layerName: "Markentitel", time: 0, frameRate: 25, duration: 3, start: 0, stretch: 100, busy: false,
    execute: async (command, params) => {
      if (command !== "layer.setText") throw new Error("Nur synthetische Schriftzuordnung verfügbar.");
      const request = z.object({ comp: z.literal(1), layer: z.literal(2), prop: z.literal(12), expectedRevision: z.number(), targetFamily: z.string(),
        fontFamilyMap: z.array(z.object({ source: z.number(), style: z.literal("Regular") })), confirmFontChange: z.literal(true) }).strict().parse(params);
      if (request.expectedRevision !== revision || request.fontFamilyMap.length !== (family === "Inter" ? 3 : 1)) throw new Error("Auswahl ist veraltet oder unvollständig.");
      family = request.targetFamily; revision++; setDisplayRevision(revision); return true;
    } };
  const tree: PropertyGroup = { uid: 0, path: "", name: "Layer", children: [{ uid: 1, path: "text", name: "Text", children: [
    { uid: 12, path: "text/sourceText", name: "Source Text", type: "text", value: document.text, document, keys: [0, 1].map(time => ({ time, value: document, in: "Hold", out: "Hold" })) },
  ] }] };
  return <main className="editor studio-editor" style={{ padding: 16, minWidth: 0 }}>
    <h1>l8editor · Schriftzuordnung</h1><p>Synthetische Text-/Font-/IPC-Daten · kein nativer Schriftproof</p>
    <Button size="sm" variant="ghost" onClick={() => { family = "Inter"; revision++; setDisplayRevision(revision); setGeneration(value => value + 1); }}>Projekt wechseln</Button>
    <output aria-label="Gespeicherte Familie">{family} · zwei Text-Keyframes</output>
    <section style={{ width: 360, maxWidth: "100%", minWidth: 0, marginTop: 16 }}><Inspector key={generation} tree={tree} context={context} name="Markentitel" expanded composition={null} tab="properties" onTabChange={() => {}} /></section>
  </main>;
}
// Exercise the same response boundary before starting this synthetic fixture.
fontFamilyPlanSchema.parse(fixture);
const root = document.getElementById("root"); if (!root) throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><QueryClientProvider client={client}><SharedTooltipProvider><FontFamilyFixture /></SharedTooltipProvider></QueryClientProvider></MotionProvider>);
