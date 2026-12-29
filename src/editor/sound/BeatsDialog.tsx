import { useState } from "react";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { ToolDialog } from "../tools/ToolDialog";
import { useToolAction } from "../tools/hooks/use-tool-action";
import type { EditorToolProps } from "../tools/types/editor-tool";
import { SoundClipField } from "./SoundClipField";
import { useSoundQuery } from "./hooks/use-sound-query";
import { initialSoundClip, soundClips } from "./lib/sound-clips";
import { readBeats } from "./lib/sound-readings";

const STEPS = [{ value: "1", label: "Jeder Schlag" }, { value: "2", label: "Jeder zweite Schlag" }, { value: "4", label: "Jeder vierte Schlag" }];
const FAILURE = "Der Takt konnte nicht markiert werden.";

export function BeatsDialog({ comp, project, busy, execute, onClose }: EditorToolProps) {
  const clips = soundClips(comp);
  const [clip, setClip] = useState(() => initialSoundClip(clips, project.selectedLayers));
  const [every, setEvery] = useState("1");
  const action = useToolAction();
  const found = useSoundQuery("audio.beats", clips.length ? { comp: comp.id, layer: clip } : null, readBeats);
  const note = found.loading ? "Takt wird gesucht …" : found.data ? `${Math.round(found.data.bpm)} Schläge pro Minute · ${Math.ceil(found.data.beats.length / Number(every))} Marker` : undefined;
  const submit = () => action.run(async (active) => {
    if (!await execute("audio.markBeats", { comp: comp.id, layer: clip, every: Number(every) })) throw new Error(FAILURE);
    if (active()) onClose();
  }, FAILURE);
  return <ToolDialog title="Takt markieren" description="Setzt Marker auf den Takt der Musik. Clips rasten beim Ziehen daran ein." submit="Marker setzen" pendingLabel="Wird markiert …"
    pending={action.pending} disabled={busy || !found.data} error={action.error ?? found.error ?? (clips.length ? null : "In dieser Komposition ist kein Clip mit Ton.")} note={note} onSubmit={() => void submit()} onClose={onClose}>
    <SoundClipField label="Musik" clips={clips} value={clip} disabled={action.pending} onChange={setClip} />
    <label className="studio-field">Marker<StudioSelect aria-label="Marker" value={every} disabled={action.pending} onValueChange={setEvery} options={STEPS} /></label>
  </ToolDialog>;
}
