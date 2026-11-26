import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ProjectWorkspace } from "../../src/editor/project/ProjectWorkspace";
import { MotionProvider } from "../../src/providers/motion-provider";
import { snapshotSchema } from "../../src/editor/lib/engine";
import "../../src/App.css";
import "../../src/editor/workspace.css";

const snapshot = snapshotSchema.parse({
  project: { path: null, dirty: false, time: 0, selectedLayers: [], items: [
    { id: 1, name: "Medien", type: "Folder" },
    { id: 2, name: "Logo · Hauptmarke.png", type: "Footage", size: [640, 360], usageCount: 3 },
    { id: 3, name: "Logo · Alternative.png", type: "Footage", size: [640, 360], usageCount: 0 },
    { id: 4, name: "Intro · Unterkomposition", type: "Composition", size: [1920, 1080], usageCount: 2 },
    { id: 5, name: "Sehr langer Medienname für die Prüfung schmaler Panels.png", type: "Footage", size: [1920, 1080], usageCount: 128 },
    { id: 6, name: "Quelle ohne Nutzungsdaten.png", type: "Footage", size: [640, 360] },
    { id: 7, name: "Deutsch", type: "Folder", parent: 1 },
    { id: 8, name: "Englisch", type: "Folder", parent: 1 },
    { id: 9, name: "Titelanimation", type: "Composition", parent: 7, size: [1920, 1080], usageCount: 2 },
    { id: 10, name: "Titelanimation", type: "Composition", parent: 8, size: [1280, 720], usageCount: 1 },
    { id: 11, name: "Master", type: "Composition", size: [1920, 1080], usageCount: 0 },
  ] }, comp: null, layer: null,
});
const large = new URLSearchParams(location.search).has("large");
if (large) {
  snapshot.project.items.push(...Array.from({ length: 5000 }, (_, index) => ({
    id: 100 + index, name: `Aufnahme ${String(index + 1).padStart(4, "0")}.mov`,
    type: "Footage", usageCount: 0,
  })));
}
Object.defineProperty(globalThis, "isTauri", { value: true, configurable: true });
Object.defineProperty(window, "__TAURI_INTERNALS__", { value: { invoke: async (command: string, args: Record<string, unknown>) => {
  if (command === "l8engine_call" && args.command === "l8.thumbnail") return null;
  if (command === "l8engine_call" && args.command === "project.usedIn") {
    const params = args.params;
    const item = params && typeof params === "object" && "item" in params ? params.item : undefined;
    if (item === 2) return { item, count: 3, comps: [
      { id: 9, name: "Titelanimation", layers: 2 }, { id: 10, name: "Titelanimation", layers: 1 },
    ] };
    const count = snapshot.project.items.find(entry => entry.id === item)?.usageCount ?? 0;
    return { item, count, comps: count ? [{ id: 11, name: "Master", layers: count }] : [] };
  }
  throw new Error("Diese UI-Prüfung erlaubt nur synthetische Vorschaudaten.");
} }, configurable: true });
const root = document.getElementById("root");
if (!root) throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><QueryClientProvider client={new QueryClient()}><main className="editor studio-editor" style={{ padding: 24 }}>
  <h1>l8editor · Mediennutzung</h1><p>Synthetische UI-Testdaten · kein Dateizugriff</p>
  <div style={{ width: 320, height: 420, display: "flex", flexDirection: "column" }}><ProjectWorkspace project={snapshot.project} active busy={false} execute={async () => false} /></div>
</main></QueryClientProvider></MotionProvider>);
