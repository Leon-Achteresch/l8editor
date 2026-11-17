import { useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mockIPC } from "@tauri-apps/api/mocks";
import { z } from "zod";
import { Button } from "../../src/components/ui/button";
import { MotionProvider } from "../../src/providers/motion-provider";
import { SharedTooltipProvider } from "../../src/components/interaction/SharedTooltipProvider";
import { TrackTimeline } from "../../src/editor/timeline/TrackTimeline";
import { clipFadesSchema } from "../../src/editor/lib/engine";
import type { TimelineClip } from "../../src/editor/timeline/types/timeline-track";
import "../../src/App.css";
import "../../src/editor/workspace.css";

const target = { comp: 1, layer: 7 };
const initial: TimelineClip = { id: target.layer, name: "Soundbett", type: "Footage", audioOnly: true, hasAudio: true, in: 1, out: 4, start: 1, stretch: 100 };
let current = initial;
let revision = 2;
const epoch = 1;
const targetSchema = z.object({ comp: z.literal(target.comp), layer: z.literal(target.layer) }).strict();

Object.defineProperty(globalThis, "isTauri", { value: true, configurable: true });
mockIPC((command, args) => {
  if (command !== "l8engine_call") throw new Error("Nur synthetische Fade-IPC.");
  z.object({ command: z.literal("audio.fadeState"), params: z.object({ target: targetSchema }) }).parse(args);
  const duration = current.out - current.in;
  const fades = current.audioFades ?? { fadeInMs: 0, fadeOutMs: 0 };
  const total = (fades.fadeInMs + fades.fadeOutMs) / 1000;
  const scale = total > duration ? duration / total : 1;
  return { target, revision, projectEpoch: epoch, duration, locked: false, fades,
    effectiveIn: fades.fadeInMs * scale / 1000, effectiveOut: fades.fadeOutMs * scale / 1000 };
});

function AudioFadesFixture() {
  const [clip, setClip] = useState(initial);
  const [selection, setSelection] = useState<number[]>([]);
  const [undo, setUndo] = useState<TimelineClip | null>(null);
  const [redo, setRedo] = useState<TimelineClip | null>(null);
  function replace(next: TimelineClip) {
    revision++;
    current = next;
    setClip(next);
  }
  function save(next: TimelineClip) {
    setUndo(clip);
    setRedo(null);
    replace(next);
  }
  return <main className="editor studio-editor mx-auto max-w-5xl p-4">
    <h1>N26 · Audiospur mit synthetischen Testdaten</h1>
    <div className="my-3 flex gap-2">
      <Button variant="outline" size="sm" disabled={!undo} onClick={() => {
        if (undo) { setRedo(clip); setUndo(null); replace(undo); }
      }}>Undo</Button>
      <Button variant="outline" size="sm" disabled={!redo} onClick={() => {
        if (redo) { setUndo(clip); setRedo(null); replace(redo); }
      }}>Redo</Button>
    </div>
    <div className="studio-panel h-72 min-w-0">
      <TrackTimeline comp={{ id: 1, name: "Titel", width: 320, height: 180, duration: 6, frameRate: 25, layers: [clip] }}
        time={0} selectedLayers={selection} busy={false} execute={async (command, params) => {
          if (command === "layer.select") {
            setSelection(z.object({ layers: z.tuple([z.literal(target.layer)]) }).parse(params).layers);
            return true;
          }
          if (command === "audio.setFades") {
            const parsed = z.object({ target: targetSchema, fades: clipFadesSchema, revision: z.literal(revision), projectEpoch: z.literal(epoch) }).parse(params);
            save({ ...clip, audioFades: parsed.fades });
            return true;
          }
          if (command === "comp.setTimelineTracks") {
            const update = z.object({ layer: z.literal(target.layer), in: z.number(), out: z.number() }).parse(params?.clip);
            save({ ...clip, in: update.in, out: update.out });
            return true;
          }
          return false;
        }} />
    </div>
  </main>;
}

const root = document.getElementById("root");
if (!root) throw new Error("Testwurzel fehlt.");
createRoot(root).render(<MotionProvider><QueryClientProvider client={new QueryClient()}><SharedTooltipProvider>
  <AudioFadesFixture />
</SharedTooltipProvider></QueryClientProvider></MotionProvider>);
