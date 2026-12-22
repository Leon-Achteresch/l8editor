import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Grid2X2, Magnet, StepForward } from "lucide-react";
import { GlossaryPalette } from "../../src/components/glossary/GlossaryPalette";
import { IconButton } from "../../src/components/interaction/IconButton";
import { SharedTooltipProvider } from "../../src/components/interaction/SharedTooltipProvider";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "../../src/components/ui/dialog";
import { Button } from "../../src/components/ui/button";
import { ExportAdvancedOptions } from "../../src/editor/export/ExportAdvancedOptions";
import { PropertyPanel } from "../../src/editor/inspector/PropertyPanel";
import { propertyGroupSchema } from "../../src/editor/inspector/lib/properties";
import { MotionProvider } from "../../src/providers/motion-provider";
import type { PropertyContext } from "../../src/editor/inspector/types/properties";
import type { ExportAdvancedOptionsProps } from "../../src/editor/export/types/export";
import "../../src/App.css";
import "../../src/editor/workspace.css";

const TICK_MS = 100;
const value = (uid: number, path: string, name: string, initial: unknown, type: string) => ({ uid, path, name, type, value: initial, keys: [] });
const tree = propertyGroupSchema.parse({ uid: 0, path: "", name: "Layer", children: [
  { uid: 1, path: "transform", name: "Transform", children: [
    value(2, "transform/anchor", "Anchor Point", [0, 0], "vec2"), value(3, "transform/position", "Position", [320, 180], "vec2"),
    value(4, "transform/scale", "Scale", [100, 100], "vec2"), value(5, "transform/rotation", "Rotation", 0, "scalar"), value(6, "transform/opacity", "Opacity", 100, "scalar"),
  ] },
  { uid: 7, path: "masks", name: "Masks", children: [value(8, "masks/1/feather", "Mask Feather", [0, 0], "vec2")] },
] });
const exportOptions: ExportAdvancedOptionsProps["options"] = { timeSpan: "comp", resolution: "full", quality: "best", audio: "auto", sampleRate: "48000", audioChannels: "stereo", proresProfile: "hq", start: "", end: "", frameRate: "", bitrate: "8000", transparency: false, motionBlur: true };

function GlossaryFixture() {
  const [tick, setTick] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setTick((count) => count + 1), TICK_MS);
    return () => clearInterval(timer);
  }, [playing]);
  const context: PropertyContext = { comp: 1, layer: 2, layerName: "Titel", projectGeneration: 1, time: tick / 10, frameRate: 30, duration: 60, start: 0, stretch: 100, busy: false, execute: async () => true };
  return <main className="editor studio-editor" style={{ display: "flex", flexDirection: "column", height: "100vh" }}>
    <header style={{ display: "flex", gap: 8, padding: 8 }}>
      <IconButton title="Einrasten" tooltip="An Kanten ausrichten" term="snapping" icon={<Magnet size={14} />} />
      <Button size="sm" variant="secondary" aria-pressed={playing} onClick={() => setPlaying(!playing)}>Wiedergabe {tick}</Button>
      <Dialog><DialogTrigger asChild><Button size="sm">Export</Button></DialogTrigger><DialogContent><DialogTitle>Export</DialogTitle><ExportAdvancedOptions options={exportOptions} onChange={() => undefined} disabled={false} /></DialogContent></Dialog>
      <span style={{ flex: 1 }} /><IconButton title="Raster" tooltip="Raster anzeigen" term="grid" icon={<Grid2X2 size={14} />} />
    </header>
    <aside className="inspector studio-panel" style={{ width: 300, marginLeft: "auto", flex: 1, minHeight: 0 }}><PropertyPanel tree={tree} context={context} name="Titel" expanded={false} /></aside>
    <footer style={{ padding: 8 }}><IconButton title="Nächster Frame" tooltip="Einen Frame weiter" term="frame" icon={<StepForward size={14} />} /></footer>
    <GlossaryPalette />
  </main>;
}

const root = document.getElementById("root");
if (!root) throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><SharedTooltipProvider><GlossaryFixture /></SharedTooltipProvider></MotionProvider>);
