import { mockIPC } from "@tauri-apps/api/mocks";
import { z } from "zod";
import type { Snapshot } from "../../../src/editor/types/editor";

const master = { id: 1, name: "Hauptfilm", width: 640, height: 360, duration: 5, frameRate: 24, layers: [] };
const child = { id: 2, name: "Untertitel", width: 320, height: 240, duration: 3, frameRate: 30, layers: [
  { id: 20, name: "Titelmotiv", type: "Solid", in: 0, out: 3, start: 0, stretch: 100 },
] };
let active = 1;
let pinned = false;
let masterExists = true;
let opacity = 100;
let replaced = false;

function snapshot(): Snapshot {
  const comp = active === 2 ? child : { ...master, name: replaced ? "Neuer Film" : master.name };
  return {
    comp, viewer: [], viewerPin: pinned ? { comp: 1, name: master.name, time: 1.5 } : null,
    project: { path: null, dirty: false, time: active === 2 ? 0.5 : 1.5, selectedLayers: active === 2 ? [20] : [],
      items: [{ id: comp.id, name: comp.name, type: "Composition" }] },
    layer: active === 2 ? { properties: { uid: 21, name: "Titelmotiv", path: "", children: [
      { uid: 22, name: "Deckkraft", type: "scalar", path: "transform/opacity", value: opacity, keys: [] },
    ] } } : null,
  };
}

function render() {
  const source = pinned || active === 1 ? master : child;
  const bitmap = document.createElement("canvas");
  bitmap.width = source.width;
  bitmap.height = source.height;
  const ctx = bitmap.getContext("2d");
  if (!ctx) throw new Error("Canvas fehlt.");
  ctx.fillStyle = source.id === 1 ? "#202d4b" : "#161923";
  ctx.fillRect(0, 0, bitmap.width, bitmap.height);
  if (source.id === 1) {
    ctx.strokeStyle = "#637494";
    ctx.strokeRect(28, 28, 584, 304);
    ctx.font = "14px monospace";
    ctx.fillStyle = "#bacbe9";
    ctx.fillText(replaced ? "NEUER FILM" : "HAUPTFILM", 49, 62);
  }
  ctx.globalAlpha = opacity / 100;
  ctx.fillStyle = "#b8f03c";
  const x = (bitmap.width - 220) / 2;
  const y = (bitmap.height - 84) / 2;
  ctx.fillRect(x, y, 220, 84);
  ctx.fillStyle = "#101012";
  ctx.font = "bold 26px sans-serif";
  ctx.fillText("Titelmotiv", x + 42, y + 52);
  return { src: bitmap.toDataURL(), time: source.id === 1 ? 1.5 : 0.5 };
}

function execute(command: string, params: Record<string, unknown>) {
  switch (command) {
    case "project.summary": return;
    case "view.splitLockedViewer":
      if (!masterExists || active !== 1 || params.comp !== 1) throw new Error("Keine Hauptkomposition im Fixture.");
      pinned = true;
      return;
    case "view.closeLockedViewer": pinned = false; return;
    case "layer.openSource": active = 2; return;
    case "prop.set":
      if (active !== 2 || params.comp !== 2 || params.layer !== 20) throw new Error("Bearbeitungsziel ist nicht die Unterkomposition.");
      opacity = z.number().min(0).max(100).parse(params.value);
      return;
    case "project.delete": pinned = false; masterExists = false; active = 2; return;
    case "file.newProject": pinned = false; masterExists = true; active = 1; replaced = true; opacity = 100; return;
    default: throw new Error(`Unbekannter Fixture-Befehl ${command}`);
  }
}

export function installViewerPinFixture() {
  Object.defineProperty(globalThis, "isTauri", { value: true, configurable: true });
  mockIPC((cmd, args) => {
    if (cmd === "l8engine_editor_update") {
      const request = z.object({ params: z.object({ command: z.string(), params: z.record(z.string(), z.unknown()), bindings: z.boolean() }) }).parse(args).params;
      execute(request.command, request.params);
      return { snapshot: snapshot(), commands: [], commandSucceeded: true, frame: render(),
        ...(request.bindings ? { bindings: { preset: "Default", commands: [] } } : {}) };
    }
    if (cmd === "l8engine_call" && z.object({ command: z.literal("project.summary") }).safeParse(args).success) return snapshot().project;
    throw new Error(`Unbekannter Fixture-Aufruf ${cmd}`);
  }, { shouldMockEvents: true });
}
