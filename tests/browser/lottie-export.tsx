import { createRoot } from "react-dom/client";
import { LottieExportNotice } from "../../src/editor/export/LottieExportNotice";
import { MotionProvider } from "../../src/providers/motion-provider";
import { lottieExportResultSchema } from "../../src/editor/export/lib/lottie-export-result";
import "../../src/App.css";
import "../../src/editor/workspace.css";

const result = lottieExportResultSchema.parse({ path: "/synthetic/exports/Markenfilm/Intro.json", bytes: 1024, warnings: [
  "Titel: Marke: per-character fonts and faux styles are not part of Lottie text (base font used)",
  "Untertitel: text exported as static glyph shapes (Source Text keys and animators are baked at time 0)",
] });
const root = document.getElementById("root");
if (!root) throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><main className="editor studio-editor" style={{ padding: 24 }}>
  <h1>l8editor · Lottie-Exporthinweise</h1><p>Synthetische UI-Testdaten · kein Export ausgeführt</p>
  <div style={{ width: "min(640px, 100%)", marginTop: 16 }}><LottieExportNotice result={result} /></div>
</main></MotionProvider>);
