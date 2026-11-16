import { createRoot } from "react-dom/client";
import { LayoutProfilesWorkspace } from "../../src/editor/layout/test/LayoutProfilesWorkspace";
import { MotionProvider } from "../../src/providers/motion-provider";
import "../../src/App.css";
import "../../src/editor/workspace.css";
import "../../src/features/shell/app-shell.css";

const root = document.getElementById("root");
if (!root) throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><LayoutProfilesWorkspace /></MotionProvider>);
