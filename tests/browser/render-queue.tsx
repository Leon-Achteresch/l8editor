import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RenderQueuePanel } from "../../src/editor/timeline/RenderQueuePanel";
import { renderQueueSchema } from "../../src/editor/timeline/lib/render-queue";
import { MotionProvider } from "../../src/providers/motion-provider";
import "../../src/App.css";
import "../../src/editor/workspace.css";
import "../../src/editor/timeline/layer-timeline.css";

const items = [
  { id: 1, compName: "Intro · 16:9", status: "Queued", statusLabel: "Queued", outputPath: "/exports/intro.mp4", renderSettingsSummary: "1920 × 1080 · 25 fps", outputModuleSummary: "H.264", extraOutputs: [] },
  { id: 2, compName: "Titel · 9:16", status: "Queued", statusLabel: "Queued", outputPath: "/exports/titel.mp4", renderSettingsSummary: "1080 × 1920 · 25 fps", outputModuleSummary: "H.264", extraOutputs: [] },
];
Object.defineProperty(globalThis, "isTauri", { value: true, configurable: true });
Object.defineProperty(window, "__TAURI_INTERNALS__", { value: { invoke: async (command: string, args: Record<string, unknown>) => {
  if (command === "l8engine_call" && args.command === "renderQueue.list") return { items: [...items], rendering: false };
  throw new Error("Nur der Lesevertrag der synthetischen Renderliste ist verfügbar.");
} }, configurable: true });
const client = new QueryClient();
client.setQueryData(["engine", "render-queue", 0], renderQueueSchema.parse({ items, rendering: false }));
const execute = async (command: string, params: Record<string, unknown>) => {
  const item = items.find(item => item.id === params.item);
  if (!item) return false;
  if (command === "renderQueue.setOutput" && typeof params.path === "string") {
    item.outputPath = params.path;
  } else if (command === "renderQueue.setRender" && typeof params.render === "boolean") {
    item.status = params.render ? "Queued" : "Unqueued";
    item.statusLabel = item.status;
  } else {
    return false;
  }
  return true;
};

const root = document.getElementById("root");
if (!root) throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><QueryClientProvider client={client}><main className="editor studio-editor" style={{ padding: 24 }}><h1>l8editor · Renderliste</h1><p>Synthetische UI-Testdaten · kein Export oder Dateizugriff</p><RenderQueuePanel active={false} comp={{ id: 1, name: "Intro", width: 1920, height: 1080, frameRate: 25, duration: 5, layers: [] }} busy={false} execute={execute} /></main></QueryClientProvider></MotionProvider>);
