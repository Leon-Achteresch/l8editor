import { useState } from "react";
import { createRoot } from "react-dom/client";
import { mockIPC } from "@tauri-apps/api/mocks";
import { z } from "zod";
import { CompositionSettingsPanel } from "../../src/editor/composition/CompositionSettingsPanel";
import { srtPreviewSchema } from "../../src/editor/composition/subtitles/lib/subtitle-import";
import fixture from "../../src/editor/composition/subtitles/test/srt-preview.json";
import { Button } from "../../src/components/ui/button";
import { MotionProvider } from "../../src/providers/motion-provider";
import { SharedTooltipProvider } from "../../src/components/interaction/SharedTooltipProvider";
import "../../src/App.css";
import "../../src/editor/workspace.css";

let revision = 14;
const text = "1\n00:00:00,010 --> 00:00:01,010\nHallo 🌿\nZweite Zeile\n\n2\n00:00:01,040 --> 00:00:02,000\n$1.layer";
Object.defineProperty(globalThis, "isTauri", { value: true, configurable: true });
mockIPC((command, args) => {
  if (command !== "l8engine_call") throw new Error("Nur synthetische SRT-Abfrage verfügbar.");
  const request = z.object({ command: z.literal("text.srtPreview"), params: z.object({ comp: z.literal(1), text: z.literal(text), animation: z.enum(["typewriter", "fadeUpCharacters"]).optional() }).strict() }).parse(args);
  return preview(request.params.animation);
});

function preview(animation?: string) {
  if (!animation) return { ...fixture, revision };
  return { ...fixture, revision, animation, cues: fixture.cues.map(cue => ({ ...cue,
    animationEnd: cue.start + Math.floor(Math.round((cue.end - cue.start) * fixture.frameRate) / 2) / fixture.frameRate,
  })) };
}

function SubtitleImportFixture() {
  const [generation, setGeneration] = useState(1);
  const [displayRevision, setDisplayRevision] = useState(revision);
  const [imported, setImported] = useState(0);
  const [animation, setAnimation] = useState("none");
  const comp = { id: 1, name: "Untertitel-Test", width: 320, height: 180, duration: 3, frameRate: 25, layers: [] };
  return <main className="editor studio-editor" style={{ padding: 16, minWidth: 0 }}>
    <h1>l8editor · SRT-Import</h1><p>Synthetische Bridge · keine native Desktop-Abnahme</p>
    <Button size="sm" variant="ghost" onClick={() => { revision++; setDisplayRevision(revision); setGeneration(value => value+1); setImported(0); }}>Projekt wechseln</Button>
    <output aria-label="Importierte Textebenen">{imported} importierte Textebenen · {animation}</output>
    <section style={{ width: 360, maxWidth: "100%", minWidth: 0, marginTop: 16 }}>
      <CompositionSettingsPanel comp={comp} generation={generation} revision={displayRevision} busy={false} execute={async (command, params) => {
        if (command !== "text.importSrt") throw new Error("Nur synthetischer SRT-Import verfügbar.");
        const request = z.object({ comp: z.literal(1), text: z.literal(text), animation: z.enum(["typewriter", "fadeUpCharacters"]).optional(), expectedPreview: srtPreviewSchema, confirmImport: z.literal(true) }).strict().parse(params);
        if (JSON.stringify(request.expectedPreview) !== JSON.stringify(srtPreviewSchema.parse(preview(request.animation)))) throw new Error("Vorschau ist veraltet.");
        setAnimation(request.animation ?? "none"); setImported(count => count + request.expectedPreview.cues.length); revision++; setDisplayRevision(revision); return true;
      }} />
    </section>
  </main>;
}
srtPreviewSchema.parse(fixture);
const root = document.getElementById("root"); if (!root) throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><SharedTooltipProvider><SubtitleImportFixture /></SharedTooltipProvider></MotionProvider>);
