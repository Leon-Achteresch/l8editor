import { createRoot } from "react-dom/client";
import { PropertyField } from "../../src/editor/inspector/PropertyField";
import { MotionProvider } from "../../src/providers/motion-provider";
import type { PropertyContext, PropertyValue } from "../../src/editor/inspector/types/properties";
import "../../src/App.css";
import "../../src/editor/workspace.css";

const documentValue = { text: "שלום (L8)!\nHello — 123", font: "Inter", style: "Italic", size: 48, justify: "Right", direction: "Rtl", paragraphs: [{ direction: "Rtl", justify: "Right" }, { direction: "Ltr", justify: "Center", space_after: 8 }], runs: [{ len: 2, style: { faux_bold: true } }] };
const property: PropertyValue = { uid: 12, name: "Source Text", path: "text/sourceText", type: "text", value: documentValue.text, document: documentValue, keys: [] };
const context: PropertyContext = { comp: 1, layer: 2, time: 0, frameRate: 30, duration: 5, start: 0, stretch: 100, busy: false, execute: async () => true };
const root = document.getElementById("root");
if (!root) throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><main className="editor studio-editor" style={{ padding: 24 }}>
  <h1>l8editor · Schreibrichtung</h1><p>Synthetische UI-Testdaten · keine Projektänderung</p>
  <section style={{ width: 320, maxWidth: "100%", marginTop: 24 }} aria-label="Text-Inspector"><PropertyField property={property} context={context} /></section>
</main></MotionProvider>);
