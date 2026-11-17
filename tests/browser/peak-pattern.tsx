import { useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mockIPC } from "@tauri-apps/api/mocks";
import { z } from "zod";
import { Inspector } from "../../src/editor/inspector/Inspector";
import { Button } from "../../src/components/ui/button";
import { MotionProvider } from "../../src/providers/motion-provider";
import { SharedTooltipProvider } from "../../src/components/interaction/SharedTooltipProvider";
import { peakApplyFixtureSchema, peakFixturePlan, peakFixtureProperty } from "../../src/editor/animation/peak/test/peak-fixture";
import type { PropertyContext, PropertyGroup } from "../../src/editor/inspector/types/properties";
import type { PeakPlan } from "../../src/editor/animation/peak/types/peak-pattern";
import "../../src/App.css";
import "../../src/editor/workspace.css";

let revision = 14;
let installed: PeakPlan | null = null;
Object.defineProperty(globalThis, "isTauri", { value: true, configurable: true });
mockIPC((command, args) => {
  const call = z.object({ command: z.literal("anim.peakPlan"), params: z.unknown() }).strict().parse(args);
  if (command !== "l8engine_call") throw new Error("Nur synthetische Peak-IPC.");
  return peakFixturePlan(call.params, installed, revision);
});

function PeakPatternFixture() {
  const [generation, setGeneration] = useState(1);
  const [keys, setKeys] = useState(peakFixtureProperty.keys);
  const [redoPlan, setRedoPlan] = useState<PeakPlan | null>(null);
  function update(plan: PeakPlan | null) {
    installed = plan;
    revision++;
    setKeys(plan?.rows.map((row) => ({ time: row.layerSeconds, value: row.value[0], in: "Linear", out: "Linear" })) ?? []);
  }

  const context: PropertyContext = {
    projectGeneration: generation, revision, comp: 1, layer: 2, layerName: "Titel", time: 1,
    frameRate: 25, duration: 10, start: 0, stretch: 100, busy: false, selectedLayerCount: 1,
    execute: async (command, params) => {
      if (command !== "anim.applyPeakPattern") return false;
      const request = peakApplyFixtureSchema.parse(params);
      const checked = peakFixturePlan({ target: request.target, settings: request.settings }, installed, revision);
      if (!checked.changed || JSON.stringify(peakApplyFixtureSchema.shape.expectedPlan.parse(checked)) !== JSON.stringify(request.expectedPlan)) return false;
      update(checked);
      setRedoPlan(null);
      return true;
    },
  };
  const tree: PropertyGroup = {
    uid: 0, path: "", name: "Titel",
    children: [{ uid: 4, path: "transform", name: "Transform", children: [
      { uid: 5, path: "transform/position", name: "Position", type: "vec3", value: [80, 45, 0], keys: [] },
      { uid: 6, path: "transform/scale", name: "Skalierung", type: "vec3", value: [100, 100, 100], keys: [] },
      { ...peakFixtureProperty, keys },
      { uid: 7, path: "transform/opacity", name: "Deckkraft", type: "scalar", value: 100, keys: [] },
    ] }],
  };

  return <main className="editor studio-editor" style={{ padding: 16, minWidth: 0 }}>
    <h1>Start–Peak–End · Inspector-Test</h1>
    <p>Synthetische Testsession · Rotation bei 25 fps</p>
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="outline" disabled={!keys.length} onClick={() => { setRedoPlan(installed); update(null); }}>Undo</Button>
      <Button size="sm" variant="outline" disabled={!redoPlan} onClick={() => { update(redoPlan); setRedoPlan(null); }}>Redo</Button>
      <Button size="sm" variant="outline" onClick={() => { update(null); setRedoPlan(null); setGeneration(generation + 1); }}>Projekt wechseln</Button>
      <output>{keys.length} Test-Keyframes</output>
    </div>
    <section style={{ width: 320, maxWidth: "100%", marginTop: 16 }}>
      <Inspector tree={tree} context={context} name="Titel" expanded composition={null} tab="properties" onTabChange={() => {}} />
    </section>
  </main>;
}

const root = document.getElementById("root");
if (!root) throw new Error("Testwurzel fehlt.");
createRoot(root).render(<MotionProvider><QueryClientProvider client={new QueryClient()}>
  <SharedTooltipProvider><PeakPatternFixture /></SharedTooltipProvider>
</QueryClientProvider></MotionProvider>);
