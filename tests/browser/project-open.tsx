import { createRoot } from "react-dom/client";
import { ProjectOpenNotice } from "../../src/editor/project/ProjectOpenNotice";
import { MotionProvider } from "../../src/providers/motion-provider";
import { projectOpenReportSchema } from "../../src/editor/project/lib/project-open-report";
import "../../src/App.css";
import "../../src/editor/workspace.css";

const report = projectOpenReportSchema.parse({ path: "/synthetic/projects/Markenfilm/Intro.ecproj", savedBy: "0.19.0", repaired: [
  "Intro: size 0 × 1080 px → 1 × 1080 px",
  "Titel: frame rate 0/1 fps → 30000/1001 fps",
], newerVersion: false });
const root = document.getElementById("root");
if (!root) throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><main className="editor studio-editor" style={{ padding: 24 }}>
  <h1>l8editor · Öffnungshinweise</h1><p>Synthetische UI-Testdaten · kein Projekt geöffnet</p>
  <div style={{ width: "min(640px, 100%)", marginTop: 16 }}><ProjectOpenNotice report={report} /></div>
</main></MotionProvider>);
