import { useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mockIPC } from "@tauri-apps/api/mocks";
import { z } from "zod";
import { Button } from "../../src/components/ui/button";
import { Inspector } from "../../src/editor/inspector/Inspector";
import { FontBatchProvider } from "../../src/editor/inspector/font-family/batch/FontBatchProvider";
import { fontBatchPlanSchema } from "../../src/editor/inspector/font-family/batch/lib/font-batch";
import { MotionProvider } from "../../src/providers/motion-provider";
import { SharedTooltipProvider } from "../../src/components/interaction/SharedTooltipProvider";
import fixture from "../../src/editor/inspector/font-family/batch/test/font-batch-plan.json";
import sourceDocument from "../../src/editor/inspector/font-family/test/text-document.json";
import type { PropertyContext, PropertyGroup } from "../../src/editor/inspector/types/properties";
import "../../src/App.css";
import "../../src/editor/workspace.css";

const target = z.object({ comp: z.number(), layer: z.number(), prop: z.number() }).strict();
const choice = z.object({ source: z.number(), style: z.string().nullable() }).strict();
let revision = 14;
const mapped = new Set<number>();
const targets = fixture.targets.map(({ comp, layer, prop }) => ({ comp, layer, prop }));
function plan(selected: z.infer<typeof target>[], family?: string, choices?: z.infer<typeof choice>[]) {
  const chosen = fixture.targets.filter(t => selected.some(s => s.comp === t.comp && s.layer === t.layer && s.prop === t.prop));
  if (chosen.length !== selected.length) throw new Error("Synthetisches Ziel fehlt.");
  const count = chosen.length;
  const inventory = { ...fixture, revision, targets: chosen, sources: fixture.sources.map(s => ({ ...s, records: s.records * count / 2 })) };
  if (!family || !choices) return inventory;
  const changed = choices.some(c => c.style !== null) ? 3 : 0;
  return { ...inventory, targets: chosen.map(t => ({ ...t, changedDocuments: changed })), changedDocuments: changed * count,
    mapping: { targetFamily: family, fontFamilyMap: choices, faces: choices.filter(c => c.style !== null).map(c => ({ source: c.source, face: 5, instance: null })) } };
}
Object.defineProperty(globalThis, "isTauri", { value: true, configurable: true });
mockIPC((command, args) => {
  if (command !== "l8engine_call") throw new Error("Nur synthetischer Schriftplan verfügbar.");
  const call = z.object({ command: z.literal("text.fontFamilyPlan"), params: z.record(z.string(), z.unknown()) }).parse(args);
  if (Array.isArray(call.params.targets)) {
    const request = z.object({ targets: z.array(target), targetFamily: z.string().optional(), fontFamilyMap: z.array(choice).optional(), expectedInventory: fontBatchPlanSchema.optional() }).strict().parse(call.params);
    if (request.targetFamily && JSON.stringify(request.expectedInventory) !== JSON.stringify(fontBatchPlanSchema.parse(plan(request.targets)))) throw new Error("Quellübersicht veraltet.");
    return plan(request.targets, request.targetFamily, request.fontFamilyMap);
  }
  const request = target.parse(call.params);
  return { ...request, revision, keys: 2, documents: 3, sources: fixture.sources.map(s => ({ id: s.id, family: s.family, style: s.style, records: s.records/2 })), families: fixture.families };
});
function FontBatchFixture() {
  const [generation, setGeneration] = useState(1);
  const [current, setCurrent] = useState(0);
  const [displayRevision, setDisplayRevision] = useState(revision);
  const [result, setResult] = useState("Keine Änderung");
  const selected = fixture.targets[current];
  if (!selected) throw new Error("Synthetische Auswahl fehlt.");
  const document = mapped.has(selected.layer) ? { ...sourceDocument, font: "JetBrains Mono", style: "Regular", runs: sourceDocument.runs.map(run => run.style.style === "Italic" ? run : { ...run, style: { ...run.style, font: "JetBrains Mono", style: "Regular" } }) } : sourceDocument;
  const context: PropertyContext = { projectGeneration: generation, revision: displayRevision, comp: selected.comp, layer: selected.layer, layerName: selected.layerName,
    time: 0, frameRate: 25, duration: 3, start: 0, stretch: 100, busy: false,
    execute: async (command, params) => {
      if (command !== "layer.setText") throw new Error("Nur synthetischer Sammelwechsel verfügbar.");
      const request = z.object({ targets: z.array(target), targetFamily: z.literal("JetBrains Mono"), fontFamilyMap: z.array(choice), expectedPlan: fontBatchPlanSchema, confirmFontChange: z.literal(true) }).strict().parse(params);
      const checked = fontBatchPlanSchema.parse(plan(request.targets,request.targetFamily,request.fontFamilyMap));
      if (JSON.stringify(checked) !== JSON.stringify(request.expectedPlan)) throw new Error("Schriftplan veraltet.");
      for (const t of request.targets) mapped.add(t.layer);
      setResult(`${request.targets.length} Ziele gemeinsam geändert · Text und je2 Text-Keyframes erhalten`); revision++; setDisplayRevision(revision); return true;
    } };
  const tree: PropertyGroup = { uid: 0, path: "", name: "Layer", children: [{ uid: 1, path: "text", name: "Text", children: [
    { uid: selected.prop, path: "text/sourceText", name: "Source Text", type: "text", value: document.text, document, keys: [0,1].map(time => ({ time, value: document, in: "Hold", out: "Hold" })) },
  ] }] };
  return <FontBatchProvider generation={generation}><main className="editor studio-editor" style={{ padding: 16, minWidth: 0 }}>
    <h1>l8editor · Sammel-Schriftwechsel</h1><p>Synthetische Projekte/IPC · kein nativer Font-/Pixelproof</p>
    <Button size="sm" variant="ghost" onClick={() => setCurrent(value => 1-value)}>Komposition wechseln</Button>
    <Button size="sm" variant="ghost" onClick={() => { mapped.clear(); revision++; setDisplayRevision(revision); setGeneration(value => value+1); setResult("Keine Änderung"); }}>Projekt wechseln</Button>
    <output>{result}</output>
    <section style={{ width: 360, maxWidth: "100%", minWidth: 0, marginTop: 16 }}><Inspector tree={tree} context={context} name={`${selected.compName} / ${selected.layerName}`} expanded composition={null} tab="properties" onTabChange={() => {}} /></section>
  </main></FontBatchProvider>;
}
fontBatchPlanSchema.parse(fixture);
const root = document.getElementById("root"); if (!root) throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><QueryClientProvider client={new QueryClient()}><SharedTooltipProvider><FontBatchFixture /></SharedTooltipProvider></QueryClientProvider></MotionProvider>);
