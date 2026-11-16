import { createRoot } from "react-dom/client";
import { ShortcutDialog } from "../../src/editor/shortcuts/ShortcutDialog";
import { MotionProvider } from "../../src/providers/motion-provider";
import "../../src/App.css";
import "../../src/editor/workspace.css";

const root = document.getElementById("root");
if (!root) throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><main className="editor studio-editor" style={{ padding: 24 }}>
  <h1>l8editor · Ausgabename</h1><p>Synthetische UI-Testdaten · keine Projektänderung</p>
  <ShortcutDialog binding={{ key: "renderQueue.setOutput", command: "renderQueue.setOutput", label: "Ausgabename", scope: "Renderliste", keys: [] }} busy={false} engineError="invalid parameters for renderQueue.setOutput: [projectVersion] requires a saved project name ending in N or _vN" execute={async () => false} onClose={() => {}} />
</main></MotionProvider>);
