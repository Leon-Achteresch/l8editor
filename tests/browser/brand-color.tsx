import { useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mockIPC } from "@tauri-apps/api/mocks";
import { z } from "zod";
import { Inspector } from "../../src/editor/inspector/Inspector";
import { Button } from "../../src/components/ui/button";
import { MotionProvider } from "../../src/providers/motion-provider";
import { SharedTooltipProvider } from "../../src/components/interaction/SharedTooltipProvider";
import { brandPlanSchema } from "../../src/editor/inspector/brand-color/lib/brand-color";
import { brandFixtureExpression, brandFixtureFill, brandFixturePlan, brandFixtureRole, brandFixtureTarget, brandFixtureTargetName } from "../../src/editor/inspector/brand-color/test/brand-fixture";
import type { PropertyContext, PropertyGroup } from "../../src/editor/inspector/types/properties";
import type { BrandFixtureDocument } from "./types/brand-color-fixture";
import "../../src/App.css";
import "../../src/editor/workspace.css";

const channel = z.number().min(0).max(1);
const rgba = z.tuple([channel, channel, channel, channel]);
const initial: BrandFixtureDocument = { binding: null, color: brandFixtureRole.color };
let current = initial;
let revision = 2;

Object.defineProperty(globalThis, "isTauri", { value: true, configurable: true });
mockIPC((command, args) => {
  if (command !== "l8engine_call") throw new Error("Nur synthetische Farb-IPC.");
  const call = z.object({ command: z.string(), params: z.object({ choice: brandPlanSchema.shape.choice.optional() }).passthrough() }).parse(args);
  switch (call.command) {
    case "color.roles":
      return { target: brandFixtureTarget, targetName: brandFixtureTargetName, roles: [{ ...brandFixtureRole, color: current.color }] };
    case "color.rolePlan":
      if (!call.params.choice || current.binding) throw new Error("Wähle eine Rolle für die freie Füllung.");
      return brandFixturePlan(call.params.choice, revision, current.color);
    case "prop.get":
      if (!current.binding) throw new Error("Füllung ist frei.");
      return { uid: 6, layer: 2, expression: brandFixtureExpression, evaluated: current.color };
    default:
      throw new Error("Unerwarteter Fixture-Aufruf.");
  }
});

function BrandColorFixture() {
  const [doc, setDoc] = useState(current);
  const [undo, setUndo] = useState<BrandFixtureDocument | null>(null);
  const [redo, setRedo] = useState<BrandFixtureDocument | null>(null);
  function update(next: BrandFixtureDocument) {
    current = next;
    revision++;
    setDoc(next);
  }
  function save(next: BrandFixtureDocument) {
    setUndo(doc);
    setRedo(null);
    update(next);
  }
  const context: PropertyContext = {
    projectGeneration: 1, revision, comp: 1, layer: 2, layerName: "Titelmarke", time: 0,
    frameRate: 25, duration: 10, start: 0, stretch: 100, busy: false, selectedLayerCount: 1,
    execute: async (command, params) => {
      if (command === "color.bindRole") {
        const request = z.object({ expectedPlan: brandPlanSchema, confirmBinding: z.literal(true) }).strict().parse(params);
        const checked = brandPlanSchema.parse(brandFixturePlan(request.expectedPlan.choice, revision, doc.color));
        if (doc.binding || JSON.stringify(checked) !== JSON.stringify(request.expectedPlan)) return false;
        save({ binding: checked, color: checked.after });
        return true;
      }
      if (command === "prop.set" && params?.path === "effects/#1/color") {
        save({ ...doc, color: rgba.parse(params.value) });
        return true;
      }
      return false;
    },
  };
  const tree: PropertyGroup = {
    uid: 1, path: "", name: "Titelmarke", children: [
      { uid: 3, path: "contents", name: "Inhalt", children: [
        { uid: 4, path: "contents/group", name: "Rechteck", children: [
          { uid: 5, path: "contents/group/contents", name: "Form", children: [
            { uid: 7, path: "contents/group/contents/fill", name: "Füllung", children: [
              { ...brandFixtureFill, expression: doc.binding?.expression },
            ] },
            { uid: 8, path: "contents/group/contents/stroke", name: "Kontur", children: [
              { ...brandFixtureFill, uid: 9, path: "contents/group/contents/stroke/color", name: "Konturfarbe", value: [1, 1, 1, 1], expression: "value" },
            ] },
          ] },
        ] },
      ] },
      { uid: 10, path: "effects", name: "Effekte", children: [
        { uid: 20, path: "effects/#1", name: doc.binding?.roleName ?? brandFixtureRole.name, children: [
          { uid: 21, path: "effects/#1/color", name: "Color Control", type: "color", value: doc.color, keys: [] },
        ] },
      ] },
    ],
  };
  return <main className="editor studio-editor p-4">
    <h1>N07 · Inspector mit synthetischen Testdaten</h1>
    <div className="my-3 flex gap-2">
      <Button size="sm" variant="outline" disabled={!undo} onClick={() => {
        if (undo) { setRedo(doc); setUndo(null); update(undo); }
      }}>Undo</Button>
      <Button size="sm" variant="outline" disabled={!redo} onClick={() => {
        if (redo) { setUndo(doc); setRedo(null); update(redo); }
      }}>Redo</Button>
    </div>
    <div className="w-80 max-w-full">
      <Inspector tree={tree} context={context} name="Titelmarke" expanded composition={null} tab="properties" onTabChange={() => {}} />
    </div>
  </main>;
}

const root = document.getElementById("root");
if (!root) throw new Error("Testwurzel fehlt.");
createRoot(root).render(<MotionProvider><QueryClientProvider client={new QueryClient()}>
  <SharedTooltipProvider><BrandColorFixture /></SharedTooltipProvider>
</QueryClientProvider></MotionProvider>);
