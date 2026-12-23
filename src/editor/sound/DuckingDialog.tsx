import { useState } from "react";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { ToolDialog } from "../tools/ToolDialog";
import { useToolAction } from "../tools/hooks/use-tool-action";
import type { EditorToolProps } from "../tools/types/editor-tool";
import { SoundClipField } from "./SoundClipField";
import { initialSoundClip, soundClips } from "./lib/sound-clips";

const AMOUNTS = [{ value: "-6", label: "Leicht · −6 dB" }, { value: "-12", label: "Mittel · −12 dB" }, { value: "-20", label: "Stark · −20 dB" }];
const SPEEDS = [{ value: "fast", label: "Schnell" }, { value: "normal", label: "Normal" }, { value: "soft", label: "Sanft" }];
const TIMES: Record<string, { attack: number; release: number }> = { fast: { attack: 0.1, release: 0.3 }, normal: { attack: 0.25, release: 0.6 }, soft: { attack: 0.6, release: 1.5 } };
const FAILURE = "Die Musik konnte nicht abgesenkt werden.";

export function DuckingDialog({ comp, project, busy, execute, onClose }: EditorToolProps) {
  const clips = soundClips(comp).filter((clip) => !clip.switches?.locked);
  const speech = soundClips(comp);
  const [music, setMusic] = useState(() => initialSoundClip(clips, project.selectedLayers));
  const [amount, setAmount] = useState("-12");
  const [speed, setSpeed] = useState("normal");
  const action = useToolAction();
  const missing = !clips.length ? "In dieser Komposition ist kein Clip mit Ton." : speech.length < 2 ? "Es fehlt ein zweiter Clip mit Sprache." : null;
  const submit = () => action.run(async (active) => {
    if (!await execute("audio.duck", { comp: comp.id, music: [music], amount: Number(amount), ...TIMES[speed] })) throw new Error(FAILURE);
    if (active()) onClose();
  }, FAILURE);
  return <ToolDialog title="Musik unter Sprache absenken" description="Die Musik wird leiser, solange in den anderen Clips jemand spricht." submit="Absenken" pendingLabel="Sprache wird gesucht …"
    pending={action.pending} disabled={busy || Boolean(missing)} error={action.error ?? missing} note="Vorhandene Pegel-Keyframes der Musik werden ersetzt." onSubmit={() => void submit()} onClose={onClose}>
    <SoundClipField label="Musik" clips={clips} value={music} disabled={action.pending} onChange={setMusic} />
    <fieldset className="studio-fields" disabled={action.pending}>
      <label className="studio-field">Stärke<StudioSelect aria-label="Stärke" value={amount} disabled={action.pending} onValueChange={setAmount} options={AMOUNTS} /></label>
      <label className="studio-field">Übergang<StudioSelect aria-label="Übergang" value={speed} disabled={action.pending} onValueChange={setSpeed} options={SPEEDS} /></label>
    </fieldset>
  </ToolDialog>;
}
